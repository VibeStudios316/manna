// Google Tag Manager and Google Analytics, for the owner's analytics. Only on the real site, so tests and previews are not counted. It loads
// after app.js, which has already taken a private link code out of the address.
if (location.hostname === 'scrollmanna.com') {
  window.dataLayer = window.dataLayer || [];
  dataLayer.push({ 'gtm.start': Date.now(), event: 'gtm.js' });
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: 'https://www.googletagmanager.com/gtm.js?id=GTM-KZ8XPK8Z' }));
  function gtag() { dataLayer.push(arguments); }
  gtag('js', new Date());
  gtag('config', 'G-S0DJE78HEN');
  document.head.append(Object.assign(document.createElement('script'), { async: true, src: 'https://www.googletagmanager.com/gtag/js?id=G-S0DJE78HEN' }));
}
