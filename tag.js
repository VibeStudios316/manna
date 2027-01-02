// Google Tag Manager and Google Analytics, for the owner's analytics. Only on the real site, so tests and previews are not counted. It loads
// after app.js, which has already taken a private link code out of the address.
if (location.hostname === 'scrollmanna.com') {
  window.dataLayer = window.dataLayer || [];
  dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  function gtag() { dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', 'G-S0DJE78HEN');
  // Google's code is large and slows the start, so it waits for the first touch, or ten seconds. What is noted above waits with it.
  const fetchTags = () => {
    if (fetchTags.done) return;
    fetchTags.done = true;
    for (const src of ['gtm.js?id=GTM-KZ8XPK8Z', 'gtag/js?id=G-S0DJE78HEN'])
      document.head.append(Object.assign(document.createElement('script'), { async: true, src: 'https://www.googletagmanager.com/' + src }));
  };
  for (const e of ['pointerdown', 'keydown', 'wheel']) addEventListener(e, () => setTimeout(fetchTags, 1000), { once: true, passive: true });
  setTimeout(fetchTags, 10000);
}
