/* Relationship Health Check settings. With endpoint empty, nothing is sent anywhere (preview state). */
window.YMS_HC_CONFIG = window.YMS_HC_CONFIG || {
  endpoint: 'https://script.google.com/macros/s/AKfycbwU5at0gPqgThmPI543DJIbc_hi-kDHSAZjkYZMeXzgbJtNZ8N3C8WiKsxcbf8A_RPohg/exec', // "YMS Health Check" Apps Script web app
  campaign: 'bare_minimum_2027',
  publicUrl: 'https://yourmindstory.co.uk/relationship-health-check/',   // permanent public address
  // Verified on the live Stan Store page, 1 Jan 2027: The Bare Minimum, £4.99
  bookUrl: 'https://stan.store/Yourmindstory/p/the-bare-minimum',
  // Link inside the saved PDF: our own page counts the click, then opens the Stan listing
  pdfBookUrl: 'https://yourmindstory.co.uk/relationship-health-check/book/',
  // "Share" link inside the saved PDF: counts the tap, then offers the public link to share
  pdfShareUrl: 'https://yourmindstory.co.uk/relationship-health-check/share/'
};
