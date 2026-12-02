from pydantic import BaseModel, Field


class MemoryCreate(BaseModel):
    title: str
    text: str


class MemoryResponse(BaseModel):
    id: int

    title: str

    summary: str | None

    memory_type: str | None

    keywords: list | None

    topics: list | None

    people: list | None

    organizations: list | None

    locations: list | None

    dates: list | None

    products: list | None

    entities: list | None

    language: str | None

    sentiment: str | None

    status: str

    class Config:
        from_attributes = True


class MemoryDetailResponse(MemoryResponse):
    """A single memory including its full original text (not sent in lists)."""

    text: str | None = Field(default=None, validation_alias="raw_text")


class MemoryUpdate(BaseModel):
    title: str
    text: str