"""Own one TV connection, including temporary handoffs to a root provider."""

import hashlib
import os
import threading
import time
from contextlib import contextmanager
from pathlib import Path
from typing import Protocol

from aerotizen import diagnostics, remote
from aerotizen.sdb import PORT, Sdb, SdbError

RECONNECT_CHECK_TIMEOUT_SECONDS = 2


class DeviceSessionError(SdbError):
    pass


class DeviceTransportError(DeviceSessionError):
    """The active operation did not complete its transport exchange."""


class RootProvider(Protocol):
    def prepare(self): ...

    def run(self, host: str, commands: tuple[str, ...]) -> dict: ...

    def disconnect(self, host: str): ...


class DeviceSession:
    """Serialize AeroTizen access to a TV across threads and CLI processes.

    A session holds its host lock until close, including while the raw connection
    is released for an external provider. Other SDK tools do not honor this lock.
    """

    def __init__(
        self,
        host,
        port=PORT,
        timeout=15,
        *,
        lock_dir=None,
        source_address=None,
        direct=False,
        bridge_receipt=None,
    ):
        self.host, self.port, self.timeout = host, port, timeout
        self.lock_dir = Path(lock_dir) if lock_dir is not None else Path(remote.CONFIG_DIR) / "sessions"
        self._mutex = threading.RLock()
        self._lock_file = None
        self._connection = None
        self._external = False
        self.source_address, self.direct = source_address, direct
        self.managed_root = False
        self.bridge_receipt = bridge_receipt

    def _new_connection(self):
        if not self.direct and self.port == PORT:
            from aerotizen import root_state

            try:
                receipt = self.bridge_receipt or root_state.find(self.host)
            except (ValueError, OSError, KeyError) as exc:
                raise DeviceSessionError(
                    "Saved root pairing is invalid; use the original private recovery record."
                ) from exc
            if receipt:
                try:
                    developer = remote.info(self.host).get("developerIP")
                except (OSError, SystemExit):
                    developer = None
                if receipt["phase"] != "removed" and developer in (None, "127.0.0.1"):
                    from aerotizen.root_bridge import BridgeSdb

                    self.managed_root = True
                    return BridgeSdb(self.host, receipt, timeout=self.timeout)
                if developer == "127.0.0.1":
                    raise DeviceSessionError(
                        "Restore Developer Mode Host PC IP to the saved PC address before using normal SDB."
                    )
                if not self.source_address:
                    import socket

                    try:
                        with socket.socket(socket.AF_INET) as probe:
                            probe.bind((developer, 0))
                        self.source_address = developer
                    except (OSError, TypeError):
                        pass
        options = {"source_address": self.source_address} if self.source_address else {}
        self.managed_root = False
        return Sdb(self.host, port=self.port, timeout=self.timeout, **options)

    def _acquire(self):
        if self._lock_file is not None:
            return
        self.lock_dir.mkdir(parents=True, exist_ok=True)
        key = hashlib.sha256(f"{self.host.lower()}:{self.port}".encode()).hexdigest()
        handle = (self.lock_dir / f"{key}.lock").open("a+b")
        try:
            if os.name == "nt":
                import msvcrt

                handle.seek(0, os.SEEK_END)
                if handle.tell() == 0:
                    handle.write(b"\0")
                    handle.flush()
                handle.seek(0)
                msvcrt.locking(handle.fileno(), msvcrt.LK_NBLCK, 1)
            else:
                import fcntl

                fcntl.flock(handle, fcntl.LOCK_EX | fcntl.LOCK_NB)
        except OSError as exc:
            handle.close()
            raise DeviceSessionError(
                f"Another AeroTizen session owns {self.host}:{self.port}; close it and retry."
            ) from exc
        self._lock_file = handle

    def connect(self):
        with self._mutex:
            if self._external:
                raise DeviceSessionError("The TV connection is handed to a root provider.")
            if self._connection is not None:
                return self
            self._acquire()
            try:
                self._connection = self._new_connection()
                self._connection.connect()
                if self.managed_root:
                    expected = self._connection.receipt["duid_sha256"]
                    if hashlib.sha256(self._connection.duid().encode()).hexdigest() != expected:
                        raise DeviceSessionError("The SDB bridge reached a different TV identity.")
            except BaseException:
                self.close()
                raise
            return self

    def close(self):
        with self._mutex:
            try:
                if self._connection is not None:
                    self._connection.close()
            finally:
                self._connection = None
                if self._lock_file is not None:
                    # Closing releases the OS lock. Keep the inode so waiting
                    # processes can never acquire locks on different files.
                    self._lock_file.close()
                    self._lock_file = None

    def __enter__(self):
        return self.connect()

    @contextmanager
    def ownership(self):
        """Hold the same TV lock for bridge management without opening SDB."""
        self._acquire()
        try:
            yield self
        finally:
            self.close()

    def __exit__(self, _exc_type, error, _traceback):
        with self._mutex:
            try:
                if isinstance(error, DeviceTransportError) and self._connection and not self.managed_root:
                    self._check_sdb_reconnect()
            finally:
                self.close()

    def _check_sdb_reconnect(self):
        connection, self._connection = self._connection, None
        started = time.monotonic()
        try:
            connection.close()
            with Sdb(
                self.host,
                port=self.port,
                timeout=RECONNECT_CHECK_TIMEOUT_SECONDS,
                source_address=self.source_address,
            ).connect(attempts=1):
                status = "ok"
        except (OSError, SdbError):
            status = "unavailable"
        diagnostics.event(
            "device.operation",
            method="reconnect",
            status=status,
            duration_ms=round((time.monotonic() - started) * 1000),
        )

    def _require_connection(self):
        if self._external or self._connection is None:
            raise DeviceSessionError("No direct TV connection is active.")
        return self._connection

    @property
    def banner(self):
        with self._mutex:
            return self._require_connection().banner

    @property
    def root_runtime_version(self):
        """Version from the authenticated bridge reply for this connection, if available."""
        with self._mutex:
            connection = self._require_connection()
            return connection.root_status.get("runtime_version") if self.managed_root else None

    def read_root_home_status(self):
        """Read fixed Home settings through the paired helper, when supported."""
        with self._mutex:
            return self._call("read_home_status") if self.managed_root else None

    def _call(self, method, *args):
        with self._mutex:
            started = time.monotonic()
            try:
                result = getattr(self._require_connection(), method)(*args)
            except BaseException as error:
                diagnostics.event(
                    "device.operation",
                    method=method,
                    error_type=type(error).__name__,
                    duration_ms=round((time.monotonic() - started) * 1000),
                )
                raise
            diagnostics.event(
                "device.operation", method=method, duration_ms=round((time.monotonic() - started) * 1000)
            )
            return result

    def capability(self):
        return self._call("capability")

    def duid(self):
        return self._call("duid")

    def applist(self):
        return self._call("applist")

    def shell(self, command):
        return self._call("shell", command)

    def shell_bounded(self, command, timeout=30, max_output=131072):
        return self._call("shell_bounded", command, timeout, max_output)

    def push(self, data, path):
        return self._call("push", data, path)

    def pull(self, path):
        return self._call("pull", path)

    def install(self, app_id, data, tool_path):
        return self._call("install", app_id, data, tool_path)

    def install_native(self, data, name):
        return self._call("install_native", data, name)

    def uninstall(self, app_id):
        return self._call("uninstall", app_id)

    def launch(self, app_id):
        return self._call("launch", app_id)

    def debug_launch(self, app_id):
        return self._call("debug_launch", app_id)

    def tcp_request(self, port, request, timeout=5, max_output=262144):
        return self._call("tcp_request", port, request, timeout, max_output)

    def forward(self, local_port, remote_port):
        return self._call("forward", local_port, remote_port)

    def root(self, provider: RootProvider, commands=()):
        """Release SDB, run a bounded root session, then restore direct access.

        A failed or interrupted root run still disconnects the external SDB client
        and reconnects. If release or reconnection fails, close and report the
        recovery failure instead of allowing use of an uncertain connection.
        """
        with self._mutex:
            connection = self._require_connection()
            if self.managed_root:
                raise DeviceSessionError(
                    "External root tools need direct SDB. Restore the saved PC host to use --root; "
                    "normal SDK commands work through the bridge."
                )
            if self.port != PORT:
                raise DeviceSessionError("The upstream root provider requires SDB port 26101.")
            provider.prepare()
            connection.close()
            self._connection = None
            self._external = True
            failure = None
            result = None
            try:
                try:
                    result = provider.run(self.host, tuple(commands))
                except BaseException as exc:
                    failure = exc
                try:
                    provider.disconnect(self.host)
                except BaseException as exc:
                    raise DeviceSessionError(
                        "Could not release the root provider's SDB session; direct access remains closed."
                        + (f" Root operation also failed: {failure}" if failure else "")
                    ) from exc
                try:
                    self._connection = self._new_connection()
                    self._connection.connect()
                except BaseException as exc:
                    raise DeviceSessionError(
                        "Root handoff ended, but direct SDB reconnection failed."
                        + (f" Root operation also failed: {failure}" if failure else "")
                    ) from exc
            except BaseException:
                self.close()
                raise
            finally:
                self._external = False
            if failure is not None:
                raise failure
            return result
