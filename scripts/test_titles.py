"""python3 scripts/test_titles.py: song titles are written as on a record."""
from titles import cased, tidy

for title, artist, want in [
        ('Phil Wickham - God Rest Ye Merry Gentlemen (Official Lyric Video)', 'Phil Wickham', 'God Rest Ye Merry Gentlemen'),
        ('for KING + COUNTRY - what if i told you? (Official Lyric Video)', 'for KING + COUNTRY', 'What If I Told You?'),
        ('Be Thou My Vision | Reawaken Hymns | Official Lyric Video', 'Reawaken Hymns', 'Be Thou My Vision'),
        ('Trip Lee - Sweet Victory', 'Reach Records', 'Trip Lee - Sweet Victory'),
        ('Jon Reddick - Holding On (Praise God) [Official Music Video]', 'Jon Reddick', 'Holding On (Praise God)')]:
    assert tidy(title, artist) == want, (title, tidy(title, artist))
assert cased('Swing low, sweet chariot') == 'Swing Low, Sweet Chariot'
print('titles are fine')
