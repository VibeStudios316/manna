"""python3 scripts/test_titles.py: song titles are written as on a record."""
from titles import cased, neat, tidy

for title, artist, want in [
        ('Phil Wickham - God Rest Ye Merry Gentlemen (Official Lyric Video)', 'Phil Wickham', 'God Rest Ye Merry Gentlemen'),
        ('for KING + COUNTRY - what if i told you? (Official Lyric Video)', 'for KING + COUNTRY', 'What If I Told You?'),
        ('Be Thou My Vision | Reawaken Hymns | Official Lyric Video', 'Reawaken Hymns', 'Be Thou My Vision'),
        ('Trip Lee - Sweet Victory', 'Reach Records', 'Trip Lee - Sweet Victory'),
        ('Jon Reddick - Holding On (Praise God) [Official Music Video]', 'Jon Reddick', 'Holding On (Praise God)')]:
    assert tidy(title, artist) == want, (title, tidy(title, artist))
for title, want in [('I Will Not Settle 🚫 | Psalm 107', 'I Will Not Settle | Psalm 107'), ('⛓️ Release Your Burdens', 'Release Your Burdens'), ('Dog’s on 🔥', 'Dog’s on 🔥'),
                    ('What is apostasy?  |  GotQuestions.org', 'What is apostasy?'), ('You Get Jesus | John Piper Clip', 'You Get Jesus | John Piper'), ('WE ARE THANKFUL', 'We Are Thankful'), ('Why Hope?', 'Why Hope?')]:
    assert neat(title) == want, (title, neat(title))
assert cased('Swing low, sweet chariot') == 'Swing Low, Sweet Chariot'
print('titles are fine')
