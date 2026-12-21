import pytest

from aerotizen import sdb


@pytest.mark.parametrize(
    "output",
    [
        "KLCDNLDVCXIVQ",
        "KLCDNLDVCXIVQ\r\n",
        "Failed open device: Operation not permitted\r\nKLCDNLDVCXIVQ\r\n",
        "\n\nFailed open device\nKLCDNLDVCXIVQ\n\n",
    ],
)
def test_duid_ignores_warning_lines(output):
    assert sdb.parse_duid(output) == "KLCDNLDVCXIVQ"


@pytest.mark.parametrize("output", ["", "\r\n", "Failed open device: Operation not permitted"])
def test_missing_duid_is_a_clear_error(output):
    with pytest.raises(sdb.SdbError, match="device ID"):
        sdb.parse_duid(output)
