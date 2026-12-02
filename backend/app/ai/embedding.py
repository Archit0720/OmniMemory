import numpy as np
from fastembed import TextEmbedding


class EmbeddingGenerator:
    """BAAI/bge-small-en-v1.5 via ONNX (fastembed): same 384-d vectors as the
    sentence-transformers model, without PyTorch, so it fits small hosts."""

    _model = None

    @classmethod
    def _get_model(cls):
        if cls._model is None:
            cls._model = TextEmbedding("BAAI/bge-small-en-v1.5")
        return cls._model

    @staticmethod
    def generate(texts):
        vectors = list(EmbeddingGenerator._get_model().embed(list(texts)))
        return np.array(vectors, dtype=np.float32)
