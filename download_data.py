"""Fetch NASA PCoE FD001 from the archived original dataset."""
import hashlib
import io
from urllib.error import URLError
from urllib.request import urlopen
from zipfile import ZipFile
from config import DATA_DIR

URL = "https://zenodo.org/records/15346912/files/CMAPSSData.zip?download=1"
MIRROR = ("https://raw.githubusercontent.com/murtazadroid/"
          "Predictive-Maintenance---Remaining-useful-life-prediction-using-CMAPSS-Dataset/"
          "9535d1e9d360939c06345df161bf9bd15cf2ae0b/CMAPSSData.zip")
MD5 = "79a22f36e80606c69d0e9e4da5bb2b7a"
NAMES = ("train_FD001.txt", "test_FD001.txt", "RUL_FD001.txt")

def main():
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    if all((DATA_DIR / n).is_file() for n in NAMES):
        return
    for source in (URL, MIRROR):
        try:
            with urlopen(source, timeout=45) as response:
                payload = response.read(30 * 1024 * 1024)
            break
        except (URLError, TimeoutError):
            if source == MIRROR:
                raise
    if hashlib.md5(payload).hexdigest() != MD5:
        raise RuntimeError("Dataset checksum mismatch; supply verified FD001 files in data/.")
    with ZipFile(io.BytesIO(payload)) as archive:
        for name in NAMES:
            members = [p for p in archive.namelist() if p.rsplit("/", 1)[-1] == name]
            if len(members) != 1:
                raise RuntimeError(f"Expected one archive member: {name}")
            (DATA_DIR / name).write_bytes(archive.read(members[0]))

if __name__ == "__main__":
    main()
