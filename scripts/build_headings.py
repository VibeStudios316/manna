"""Builds data/headings.txt, the Berean Standard Bible's own section headings, from the publisher's files.
Unzip https://bereanbible.com/bsb_usfm.zip into a new folder and run: python3 scripts/build_headings.py that/folder
Each line: the verse a heading stands before, a tab, the heading."""
import pathlib, re, sys
DATA = pathlib.Path(__file__).resolve().parent.parent / 'data'
books = list(dict.fromkeys(l.split('\t')[0].rsplit(' ', 1)[0] for l in (DATA / 'bible.txt').read_text(encoding='utf-8').splitlines()))
OTHER = {'Psalms': 'Psalm', 'Song of Songs': 'Song of Solomon'}
found = {}
for path in pathlib.Path(sys.argv[1]).glob('*.usfm'):
    book, chapter, waiting = '', 0, []
    for line in path.read_text(encoding='utf-8-sig').splitlines():
        if line.startswith('\\h '): book = line[3:].strip(); book = book if book in books else OTHER.get(book, book)
        elif line.startswith('\\c '): chapter = int(line.split()[1])
        elif re.match(r'\\s[123]? ', line):
            text = re.sub(r'\\f .*?\\f\*|\\x .*?\\x\*', '', line.split(' ', 1)[1])
            text = ' '.join(re.sub(r'\\\+?\w+\*?', '', re.sub(r'\|[^\\]*', '', text)).split())
            if text: waiting.append(text)
        for verse in re.findall(r'\\v (\d+)', line):
            if waiting: found[(books.index(book), chapter, int(verse))] = ' / '.join(waiting); waiting = []
(DATA / 'headings.txt').write_text(''.join(f'{books[b]} {c}:{v}\t{t}\n' for (b, c, v), t in sorted(found.items())), encoding='utf-8')
print(len(found), 'headings in', len({b for b, _, _ in found}), 'books')
