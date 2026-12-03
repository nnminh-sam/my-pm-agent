/**
 * A failure of the storage layer itself (missing configuration, bad path, inconsistent stored data), as opposed to
 * a caller mistake. Its own module so `db.ts`, `store/` and `repository/` can throw it without importing `repo.ts`.
 */
export class StorageError extends Error {}
