from qdrant_client import QdrantClient
from qdrant_client.models import (
    Distance,
    FieldCondition,
    Filter,
    MatchValue,
    PayloadSchemaType,
    PointStruct,
    VectorParams,
)

from app.core.config import settings


if settings.QDRANT_URL:
    client = QdrantClient(
        url=settings.QDRANT_URL,
        api_key=settings.QDRANT_API_KEY or None,
    )
else:
    # No Qdrant Cloud configured: use an embedded on-disk store.
    client = QdrantClient(path=settings.QDRANT_LOCAL_PATH)

COLLECTION_NAME = settings.QDRANT_COLLECTION


# Qdrant Cloud refuses filtered searches on fields that have no payload index.
INDEXED_FIELDS = ("user_id", "memory_id", "memory_type", "upload_date")

_indexes_ready = False


def ensure_indexes():
    """Create keyword indexes for the filter fields (safe to repeat)."""
    global _indexes_ready

    if _indexes_ready:
        return

    for field in INDEXED_FIELDS:
        client.create_payload_index(
            collection_name=COLLECTION_NAME,
            field_name=field,
            field_schema=PayloadSchemaType.KEYWORD,
        )

    _indexes_ready = True


def ensure_collection(vector_size: int):
    existing_collections = client.get_collections().collections

    collection_exists = any(
        collection.name == COLLECTION_NAME
        for collection in existing_collections
    )

    if not collection_exists:
        client.create_collection(
            collection_name=COLLECTION_NAME,
            vectors_config=VectorParams(
                size=vector_size,
                distance=Distance.COSINE,
            ),
        )

    ensure_indexes()


def add_memory(
    memory_id,
    user_id,
    title,
    source_type,
    chunks,
    embeddings,
    memory_type=None,
    people=None,
    organizations=None,
    locations=None,
    dates=None,
    products=None,
    upload_date=None,
):
    if len(chunks) == 0:
        return

    vector_size = len(embeddings[0])

    ensure_collection(vector_size)

    points = []

    for index, chunk in enumerate(chunks):
        point_id = int(f"{memory_id}{index:04d}")

        payload = {
            "memory_id": str(memory_id),
            "user_id": str(user_id),
            "title": title,
            "source_type": source_type,
            "chunk_index": index,
            "text": chunk,
            "memory_type": memory_type or "",
            "people": people or [],
            "organizations": organizations or [],
            "locations": locations or [],
            "dates": dates or [],
            "products": products or [],
            "upload_date": upload_date or "",
        }

        points.append(
            PointStruct(
                id=point_id,
                vector=embeddings[index].tolist(),
                payload=payload,
            )
        )

    client.upsert(
        collection_name=COLLECTION_NAME,
        points=points,
    )


def delete_memory(memory_id):
    existing_collections = client.get_collections().collections

    collection_exists = any(
        collection.name == COLLECTION_NAME
        for collection in existing_collections
    )

    if not collection_exists:
        return

    ensure_indexes()

    client.delete(
        collection_name=COLLECTION_NAME,
        points_selector=Filter(
            must=[
                FieldCondition(
                    key="memory_id",
                    match=MatchValue(
                        value=str(memory_id)
                    ),
                )
            ]
        ),
    )


def query_memories(
    query_embedding,
    user_id,
    top_k=10,
    memory_type=None,
    upload_date=None,
):
    existing_collections = client.get_collections().collections

    collection_exists = any(
        collection.name == COLLECTION_NAME
        for collection in existing_collections
    )

    if not collection_exists:
        return []

    ensure_indexes()

    conditions = [
        FieldCondition(
            key="user_id",
            match=MatchValue(
                value=str(user_id)
            ),
        )
    ]

    if memory_type:
        conditions.append(
            FieldCondition(
                key="memory_type",
                match=MatchValue(
                    value=memory_type
                ),
            )
        )

    if upload_date:
        conditions.append(
            FieldCondition(
                key="upload_date",
                match=MatchValue(
                    value=upload_date
                ),
            )
        )

    results = client.query_points(
        collection_name=COLLECTION_NAME,
        query=query_embedding.tolist(),
        query_filter=Filter(
            must=conditions
        ),
        limit=top_k,
        with_payload=True,
    )

    return results.points


def similar_memories(memory_id, user_id, limit=20, min_score=0.6):
    """Other memories of this user whose text is semantically close.

    Returns {memory_id: best chunk similarity}. Compares the memory's first
    chunk against every chunk of the user's other memories.
    """
    existing_collections = client.get_collections().collections

    if not any(
        collection.name == COLLECTION_NAME
        for collection in existing_collections
    ):
        return {}

    ensure_indexes()

    seed = client.retrieve(
        collection_name=COLLECTION_NAME,
        ids=[int(f"{memory_id}0000")],
        with_vectors=True,
    )

    if not seed:
        return {}

    results = client.query_points(
        collection_name=COLLECTION_NAME,
        query=seed[0].vector,
        query_filter=Filter(
            must=[
                FieldCondition(
                    key="user_id",
                    match=MatchValue(value=str(user_id)),
                )
            ],
            must_not=[
                FieldCondition(
                    key="memory_id",
                    match=MatchValue(value=str(memory_id)),
                )
            ],
        ),
        limit=limit,
        with_payload=True,
    )

    best = {}

    for point in results.points:
        other_id = int(point.payload["memory_id"])
        best[other_id] = max(best.get(other_id, 0.0), point.score)

    return {
        other_id: score
        for other_id, score in best.items()
        if score >= min_score
    }
