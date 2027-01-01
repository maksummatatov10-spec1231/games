import os
import shutil
import sys
import zipfile

root = os.path.expanduser('~/.local/share/godot/export_templates/4.3.stable')
os.makedirs(root, exist_ok=True)
try:
    with zipfile.ZipFile('/tmp/godot-templates.tpz') as archive:
        names = archive.namelist()
        print('Archive entries:', names[:60], flush=True)
        found = []
        for info in archive.infolist():
            if info.is_dir():
                continue
            name = os.path.basename(info.filename)
            if name.startswith('windows_') and name.endswith('.zip'):
                with archive.open(info) as source, open(os.path.join(root, name), 'wb') as destination:
                    shutil.copyfileobj(source, destination)
                found.append(name)
        print('Windows templates:', sorted(found), flush=True)
        if 'windows_release_x64.zip' not in found:
            raise RuntimeError('windows_release_x64.zip was not found; entries: ' + repr(names[:100]))
except Exception as error:
    print('::error title=Godot template extraction::' + repr(error), flush=True)
    raise
