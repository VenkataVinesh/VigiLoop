import io, zipfile, urllib.request, hashlib
url = "https://github.com/Swiss-ai-Weeks/tcs-2026-samples/raw/HEAD/Phish-Samples.zip"
data = urllib.request.urlopen(url, timeout=60).read()
open("/samples/Phish-Samples.zip", "wb").write(data)
print("bytes", len(data), "sha256", hashlib.sha256(data).hexdigest()[:16])
z = zipfile.ZipFile(io.BytesIO(data))
for i in z.infolist(): print(i.file_size, i.filename)
readme = next(n for n in z.namelist() if n.endswith("README.txt"))
print("----- README.txt (data, from the archive)")
print(z.read(readme).decode("utf-8", "replace")[:3500])
