from app.models.memory import Memory
from app.models.memory_relation import MemoryRelation

from app.repositories.memory_relation_repository import (
    MemoryRelationRepository
)

# (memory column, relation type, weight). Specific entities say more than
# generic topics or keywords.
CATEGORIES = [
    ("products", "PRODUCT", 1.0),
    ("people", "PERSON", 1.0),
    ("organizations", "ORGANIZATION", 1.0),
    ("locations", "LOCATION", 0.8),
    ("topics", "TOPIC", 0.5),
    ("keywords", "KEYWORD", 0.3),
]

SEMANTIC_MIN_SCORE = 0.7


def normalize(items):
    """{'alice': 'Alice'}: compare names ignoring case and spacing."""
    result = {}

    for item in items or []:
        text = str(item).strip()

        if text:
            result.setdefault(" ".join(text.lower().split()), text)

    return result


class RelationService:

    @staticmethod
    def semantic_scores(memory):
        """Similarity to the user's other memories from the vector store.

        Best effort: if the vector store is unavailable the graph still gets
        its entity-based links.
        """
        try:
            from app.vectorstore.chroma_manager import similar_memories

            return similar_memories(
                memory.id,
                memory.user_id,
                min_score=SEMANTIC_MIN_SCORE
            )

        except Exception as error:
            print(f"Semantic linking skipped: {error}", flush=True)
            return {}

    @staticmethod
    def build(
        db,
        memory,
        only_older=False,
        clear=True
    ):
        """Link `memory` to the user's other memories.

        only_older: compare only with lower ids (used when rebuilding every
        memory so each pair is stored once).
        """

        if clear:
            MemoryRelationRepository.delete_existing(
                db,
                memory.id
            )

        query = db.query(Memory).filter(
            Memory.user_id == memory.user_id,
            Memory.id != memory.id
        )

        if only_older:
            query = query.filter(Memory.id < memory.id)

        semantic = RelationService.semantic_scores(memory)

        mine = {
            column: normalize(getattr(memory, column))
            for column, _, _ in CATEGORIES
        }

        for other in query.all():

            shared = []
            best_type = None
            best_weight = 0.0
            score = 0.0

            for column, relation_type, weight in CATEGORIES:

                theirs = normalize(getattr(other, column))

                common = set(mine[column]) & set(theirs)

                if not common:
                    continue

                shared.extend(mine[column][key] for key in sorted(common))

                score += weight * len(common)

                if weight > best_weight:
                    best_weight = weight
                    best_type = relation_type

            similarity = semantic.get(other.id, 0.0)

            if not shared and similarity == 0.0:
                continue

            confidence = max(
                min(1.0, score / 3),
                similarity
            )

            relation = MemoryRelation(

                memory_id=memory.id,

                related_memory_id=other.id,

                relation_type=best_type or "SIMILAR",

                confidence=confidence,

                shared_entities=",".join(shared)

            )

            MemoryRelationRepository.create(
                db,
                relation
            )

    @staticmethod
    def rebuild_all(db, user_id):
        """Recompute every link for a user (after upgrading the linking logic)."""

        memories = (
            db.query(Memory)
            .filter(Memory.user_id == user_id)
            .order_by(Memory.id)
            .all()
        )

        for memory in memories:
            MemoryRelationRepository.delete_existing(db, memory.id)

        for memory in memories:
            RelationService.build(
                db,
                memory,
                only_older=True,
                clear=False
            )

        return len(memories)
