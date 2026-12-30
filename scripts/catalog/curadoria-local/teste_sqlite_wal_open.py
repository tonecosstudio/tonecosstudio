"""WAL must be initialized once, not re-requested for every smart writer.

Offline, isolated paths. Run from curadoria-local:
  python teste_sqlite_wal_open.py
"""
from contextlib import closing
from pathlib import Path
from unittest.mock import patch
import sqlite3
import tempfile

import smart_curadoria as smart

with tempfile.TemporaryDirectory(prefix="tonart-wal-policy-") as folder:
    path = Path(folder) / "curadoria.sqlite3"
    original = smart.ManagedConnection.execute
    statements = []

    def track(self, sql, *args, **kwargs):
        statements.append(str(sql).strip().upper().replace(" ", ""))
        return original(self, sql, *args, **kwargs)

    with patch.object(smart.ManagedConnection, "execute", track):
        with smart.db_open(path) as db:
            db.execute("CREATE TABLE sample (id INTEGER PRIMARY KEY)")
            db.execute("INSERT INTO sample(id) VALUES(1)")
            db.commit()
        assert statements.count("PRAGMAJOURNAL_MODE=WAL") == 1, statements
        statements.clear()

        # An open read snapshot must not meet a redundant journal-mode setter.
        with closing(sqlite3.connect(path, timeout=5)) as reader:
            reader.execute("BEGIN")
            assert reader.execute("SELECT count(*) FROM sample").fetchone()[0] == 1
            with smart.db_open(path) as writer:
                writer.execute("INSERT INTO sample(id) VALUES(2)")
                writer.commit()
            assert "PRAGMAJOURNAL_MODE=WAL" not in statements, statements
            reader.rollback()
            assert reader.execute("SELECT count(*) FROM sample").fetchone()[0] == 2

    with closing(sqlite3.connect(path)) as verifier:
        assert verifier.execute("PRAGMA journal_mode").fetchone()[0] == "wal"
        assert verifier.execute("PRAGMA quick_check(1)").fetchone()[0] == "ok"

print("SQLITE WAL CONNECTION POLICY TESTS OK")
