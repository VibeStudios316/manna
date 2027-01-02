"""What may not come into the feed, whoever made it. refresh.py applies this to everything new and to everything it kept,
and check_text.py fails when something in data/ breaks it.

Manna is opened by people of any age, so subjects for adults stay out, also when a trusted pastor speaks about them.
"""
import re

# Subjects for adults. Looked for in titles, and in the descriptions of new Shorts and podcast episodes.
ADULT = re.compile('|'.join([
    r"\b(sex|sexes|sexual\w*|sexting|sexy|porn\w*|erotic\w*|orgasm\w*|masturbat\w*|nude|nudes|nudity|bikini\w*|lingerie|strippers?|strip club|prostitut\w*|brothels?|escorts?|hookers?)\b",
    r"\b(lust|lusts|lustful|adulter\w*|fornicat\w*|incest\w*|polyamor\w*|polygam\w*|purity culture|one.night stand|hook.?ups?|an affair)\b",
    r"\b(rape|raped|rapes|rapist\w*|molest\w*|grooming|abus\w*|traffick\w*|suicid\w*|self.?harm|abort\w*|miscarr\w*|behead\w*|tortur\w*|massacre\w*|serial killers?|murder\w*|concubin\w*|dismember\w*|chopp(ed|ing) up|sacrificed? (his|her|their) (son|daughter|child\w*))\b",
    r"\b(cocaine|heroin|meth|fentanyl|marijuana|overdos\w*|drug dealers?)\b",
    r"\b(fuck\w*|shit\w*|bitch\w*|bastards?|assholes?|whores?|sluts?|wtf|bullshit|goddamn\w*)\b",
    "\U0001F347|\U0001F33D|\U0001F346|\U0001F351|\U0001F51E"]), re.I)  # emoji that stand for such words: grapes for rape, corn for porn
# Insults, sensations and quarrels. Looked for in the titles of Shorts, on every channel.
HARSH = re.compile('|'.join([
    r"half a brain|intolerant|damnable|\bfools\b|liberal|rebellion against|women preaching|clothing|\bowns\b|\bdestroy(s|ed) (an? )?(atheist|liberal)|laughs? at|will shock|redneck",
    r"death penalty|antisemit|justice system|racis|violence|horror|illuminati|freemason|conspirac|tarot|horoscope|astrolog|\bwitch|psychic|extreme fighting|logan paul|billie jean|mcconaughey",
    r"\bpope\b|papacy|papal|icon veneration|immaculate conception|he gets us|offend everyone|hate the things|backlash|shot caller|shapiro|talarico|debunked|new book|gift of sing"]), re.I)
# Disputes and the news. Left out of the Shorts too.
DISPUTED = re.compile('|'.join([
    r"catholic|orthodox|protestant|denominat|luther\b|schism|relics?\b|\bmary\b|\bsaints?\b|sola scriptura|canon\b|creed|calvinis|infant|bapti[sz]|tongues|spiritual gifts|founded by",
    r"muslim|islam|hindu|buddh|mormon|joseph smith|scien(ce|tology)|other religions?|every religion|gospel of barnabas|shroud|near-death",
    r"politic|republican|democrat|election|vote|nationalis|right vs left|world leader|trump|kirk|iran\b|israel\b|immigra|feminis|misogyn|trad wife|women (be|pray)|gender|\bgay\b|drag queen|love is love",
    r"demon|possess|deliverance|satan|occult|\bcult\b|ghosts?|zombies?|trick or treat|antichrist|end times|tribulation|666|harlot|unforgivable|apostles|false prophets?|church founded",
    r"lust|hook.?up|spicy|guard your eyes|\U0001F33D|contracepti|before marriage|divorce|killed|judas|hell\b|wicked woman|lose your salvation|free will|does god choose",
    r"fraud|con man|crazy lady|very confused|defends himself|exposing|debate|viral churches|spectacle|sermon prop|worship leaders|wom[ae]n .*pastors?|influencer",
    r"lgbt|homosexual|lesbian|\btrans\b|transgender|pronoun|progressive|banned|hateful|anti.?women|degrades|female pastors?|woman lead|multiple wives|self.?pleasure|stripper|sexual|virgin",
    r"tik.?tok|youtuber|celebrit|demi lovato|laughably|\bwrong\b.*(pastor|church)|(pastor|church).*\bwrong\b|\bjews?\b|jewish|cheeses|jesse lee|venom|crown of thorns|problem with (christians|modern)|ark of the covenant|\bwars?\b|heretic|heresy|hebrew israel",
    r"\bai\b|chatgpt|trivia|guess|comic con|dr\. doom|batman|superman|\bthor\b|freddy|the chosen|challenge|bloopers|laughing|unboxing|my new book|chapter was|introducing|promo|nashvill|subscribe|my jacket|thrifting|went to|bestie"]), re.I)
# Left out by hand after reading every title on 2026-12-27.
OUT = {'s-hmsPdj0Y6LM',  # the owner had it taken out: it gives no context
       's-T23M0WwIjo4',  # the owner had it taken out because of its picture
       's-FOYy6oYKCNo', 's-ZfJRPMCFMhc', 's-_cs0kGPM6_4', 's-gCgRKHi2I_4', 's-qo1PeyQoWdo',  # incest, Ham and Noah, mockery, quarrels
       's-JHMR822FLvE', 's-p-ZZBimMUek', 's-y4qWcxaI4ik', 's-cA-yyqajUAg', 's-dVu4mCYHZyo', 's-rmtrp9V7Y1k'}  # adverts and jokes

def fits(title, about=''):
    """Whether a video or an episode may come in, by its title and, where known, its description."""
    return not ADULT.search(title) and not ADULT.search(about)
def fits_short(title, about=''):
    return fits(title, about) and not HARSH.search(title) and not DISPUTED.search(title)
