"""Writes data/months/: the readings of data/devotionals.json and data/old_soul.json, one file for each month, unchanged.
The app shows only the readings of these days, so it does not have to fetch a whole year. Search still uses the whole file.

Usage, after either file has changed: python3 scripts/split_months.py
"""
import json, pathlib

DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
MONTHS = 'january february march april may june july august september october november december'.split()
BOOKS = {'spurgeon': ('devotionals.json', lambda r: MONTHS.index(r['date'].split('-')[0]) + 1), 'soul': ('old_soul.json', lambda r: int(r['date'].split('-')[0]))}


def files():
    """{file name: its rows}"""
    out = {}
    for book, (name, month) in BOOKS.items():
        for row in json.loads((DATA / name).read_text(encoding='utf-8')): out.setdefault(f'{book}-{month(row)}.json', []).append(row)
    return out


if __name__ == '__main__':
    (DATA / 'months').mkdir(exist_ok=True)
    for name, rows in files().items():
        (DATA / 'months' / name).write_text('[\n' + ',\n'.join(json.dumps(r, ensure_ascii=False) for r in rows) + '\n]\n', encoding='utf-8')
