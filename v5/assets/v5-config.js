/* V5 config (staging default). Endpoint and staging key are supplied at test/release time and never committed. */
window.YMS_V5_CONFIG = window.YMS_V5_CONFIG || {
  endpoint: '', env: 'staging', analyticsMode: 'stub', ga4Id: 'G-0MFXQ5ETCD', clarityId: 'xl81ev553e',
  // Cookie banner wording: PROPOSED 7 Dec, awaiting owner approval (same wording as the live site's banner).
  consentText: { heading: 'Improve your experience', body: 'Analytics help me improve this quiz.', privacyUrl: '/privacy.html',
    privacyLabel: 'Privacy', accept: 'Accept', reject: 'Reject' }
};
