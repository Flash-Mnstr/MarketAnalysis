import socket
import tempfile
import threading
import time
import unittest
from pathlib import Path
from types import SimpleNamespace
from unittest import mock

from marketanalysis import desktop
from marketanalysis.store import Store


class RunTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.data = Path(tmp.name)
        self.address = self.data / "address.txt"

    def test_a_second_start_opens_a_window_on_the_first(self):
        with open(self.data / "running.lock", "a") as first:
            self.assertTrue(desktop.take_lock(first))
            self.address.write_text("http://127.0.0.1:8765/")
            with mock.patch.object(desktop, "show", return_value=True) as show, \
                    mock.patch.object(desktop, "host") as host:
                desktop.run(self.data)
        host.assert_not_called()
        self.assertEqual(show.call_args.args[0], "http://127.0.0.1:8765/")
        self.assertTrue(self.address.exists())

    def test_an_address_left_by_a_killed_copy_is_ignored(self):
        self.address.write_text("http://127.0.0.1:1/")
        with mock.patch.object(desktop, "host") as host:
            desktop.run(self.data)
        host.assert_called_once()
        self.assertFalse(self.address.exists())

    def test_a_port_in_use_is_skipped(self):
        store = Store(self.data / "t.db")
        self.addCleanup(store._conn.close)
        collector = SimpleNamespace(league="L")
        with socket.socket() as other:
            other.bind(("127.0.0.1", 0))
            other.listen()
            used = other.getsockname()[1]
            with mock.patch.object(desktop, "PORTS", [used, 0]):
                httpd, port = desktop.bind(store, collector)
        httpd.server_close()
        self.assertEqual(port, 0)


class WindowTest(unittest.TestCase):
    def setUp(self):
        tmp = tempfile.TemporaryDirectory()
        self.addCleanup(tmp.cleanup)
        self.profile = Path(tmp.name)
        self.lock = self.profile / "lockfile"

    def test_waits_until_the_window_closes(self):
        threading.Timer(0.1, self.lock.touch).start()
        threading.Timer(0.4, self.lock.unlink).start()
        t = time.monotonic()
        self.assertTrue(desktop.wait_for_close(self.profile, start=5, poll=0.02))
        self.assertGreater(time.monotonic() - t, 0.35)

    def test_window_that_never_opens(self):
        self.assertFalse(desktop.wait_for_close(self.profile, start=0.1, poll=0.02))


if __name__ == "__main__":
    unittest.main()
