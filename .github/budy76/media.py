"""Read only pinned Android resources, never extract ZIP paths to disk."""
import io
import wave
import zipfile
from pathlib import Path
from PIL import Image


def media(source, filename):
    archive = source / 'Budy_Android_Assets.zip'
    single = source / filename
    if archive.exists():
        if single.exists():
            raise ValueError('ambiguous resource source')
        with zipfile.ZipFile(archive) as z:
            entry, = [e for e in z.infolist() if Path(e.filename).name == filename]
            if entry.file_size > 32*1024*1024 or entry.flag_bits & 1:
                raise ValueError('invalid ZIP member')
            data = z.read(entry)
    else:
        data = single.read_bytes()
    if filename.endswith('.wav'):
        with wave.open(io.BytesIO(data), 'rb') as sound:
            count = sound.getnframes()
            width = sound.getsampwidth()
            channels = sound.getnchannels()
            if not count or len(sound.readframes(count)) != count*width*channels:
                raise ValueError('truncated WAV')
    else:
        with Image.open(io.BytesIO(data), formats=['WEBP']) as picture:
            if picture.width*picture.height > 16777216:
                raise ValueError('oversized bitmap')
            picture.load()
    return data
