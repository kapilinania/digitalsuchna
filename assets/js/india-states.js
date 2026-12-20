/**
 * Digital Suchna - Canonical Directory of All 28 Indian States & 8 Union Territories
 * Used for Central vs. State-wise job filtering, live counts, and admin selection.
 */
(function (window) {
  'use strict';

  var STATES = [
    // Popular / frequently searched first for cleaner initial view
    { name: 'Rajasthan', code: 'RJ', slug: 'rajasthan', type: 'State', popular: true },
    { name: 'Uttar Pradesh', code: 'UP', slug: 'uttar-pradesh', type: 'State', popular: true },
    { name: 'Bihar', code: 'BR', slug: 'bihar', type: 'State', popular: true },
    { name: 'Madhya Pradesh', code: 'MP', slug: 'madhya-pradesh', type: 'State', popular: true },
    { name: 'Delhi', code: 'DL', slug: 'delhi', type: 'UT', popular: true },
    { name: 'Maharashtra', code: 'MH', slug: 'maharashtra', type: 'State', popular: true },
    { name: 'Haryana', code: 'HR', slug: 'haryana', type: 'State', popular: true },
    { name: 'Gujarat', code: 'GJ', slug: 'gujarat', type: 'State', popular: true },
    { name: 'Punjab', code: 'PB', slug: 'punjab', type: 'State', popular: true },
    { name: 'West Bengal', code: 'WB', slug: 'west-bengal', type: 'State', popular: true },
    { name: 'Uttarakhand', code: 'UK', slug: 'uttarakhand', type: 'State', popular: true },
    { name: 'Jharkhand', code: 'JH', slug: 'jharkhand', type: 'State', popular: true },

    // Remaining States & UTs
    { name: 'Andhra Pradesh', code: 'AP', slug: 'andhra-pradesh', type: 'State', popular: false },
    { name: 'Arunachal Pradesh', code: 'AR', slug: 'arunachal-pradesh', type: 'State', popular: false },
    { name: 'Assam', code: 'AS', slug: 'assam', type: 'State', popular: false },
    { name: 'Chhattisgarh', code: 'CG', slug: 'chhattisgarh', type: 'State', popular: false },
    { name: 'Goa', code: 'GA', slug: 'goa', type: 'State', popular: false },
    { name: 'Himachal Pradesh', code: 'HP', slug: 'himachal-pradesh', type: 'State', popular: false },
    { name: 'Karnataka', code: 'KA', slug: 'karnataka', type: 'State', popular: false },
    { name: 'Kerala', code: 'KL', slug: 'kerala', type: 'State', popular: false },
    { name: 'Manipur', code: 'MN', slug: 'manipur', type: 'State', popular: false },
    { name: 'Meghalaya', code: 'ML', slug: 'meghalaya', type: 'State', popular: false },
    { name: 'Mizoram', code: 'MZ', slug: 'mizoram', type: 'State', popular: false },
    { name: 'Nagaland', code: 'NL', slug: 'nagaland', type: 'State', popular: false },
    { name: 'Odisha', code: 'OD', slug: 'odisha', type: 'State', popular: false },
    { name: 'Sikkim', code: 'SK', slug: 'sikkim', type: 'State', popular: false },
    { name: 'Tamil Nadu', code: 'TN', slug: 'tamil-nadu', type: 'State', popular: false },
    { name: 'Telangana', code: 'TS', slug: 'telangana', type: 'State', popular: false },
    { name: 'Tripura', code: 'TR', slug: 'tripura', type: 'State', popular: false },
    { name: 'Andaman & Nicobar', code: 'AN', slug: 'andaman-and-nicobar', type: 'UT', popular: false },
    { name: 'Chandigarh', code: 'CH', slug: 'chandigarh', type: 'UT', popular: false },
    { name: 'Dadra & Nagar Haveli and Daman & Diu', code: 'DN', slug: 'dadra-nagar-haveli-daman-diu', type: 'UT', popular: false },
    { name: 'Jammu & Kashmir', code: 'JK', slug: 'jammu-and-kashmir', type: 'UT', popular: false },
    { name: 'Ladakh', code: 'LA', slug: 'ladakh', type: 'UT', popular: false },
    { name: 'Lakshadweep', code: 'LD', slug: 'lakshadweep', type: 'UT', popular: false },
    { name: 'Puducherry', code: 'PY', slug: 'puducherry', type: 'UT', popular: false }
  ];

  function inferJobScope(job) {
    var scope = String((job && job.jobScope) || '').trim().toLowerCase();
    if (scope === 'central') return 'Central';
    if (scope === 'state') return 'State';
    var cat = String((job && job.categorySlug) || '').toLowerCase();
    if (cat.indexOf('central') !== -1) return 'Central';
    var st = String((job && job.state) || '').toLowerCase();
    if (st === 'all india' || st === 'central') return 'Central';
    return st ? 'State' : 'Central';
  }

  function inferJobState(job) {
    var raw = String((job && job.state) || '').trim();
    if (raw) {
      var low = raw.toLowerCase();
      if (low === 'all india' || low === 'central') return 'All India';
      var matched = STATES.find(function (s) {
        return s.name.toLowerCase() === low || s.slug === low || s.code.toLowerCase() === low;
      });
      return matched ? matched.name : raw;
    }
    var cat = String((job && job.categorySlug) || '').toLowerCase();
    for (var i = 0; i < STATES.length; i++) {
      if (cat.indexOf(STATES[i].slug) !== -1) return STATES[i].name;
    }
    return inferJobScope(job) === 'Central' ? 'All India' : '';
  }

  function computeCounts(jobs) {
    var list = jobs || [];
    var centralCount = 0;
    var stateTotalCount = 0;
    var byState = {};
    STATES.forEach(function (s) { byState[s.name] = 0; });

    list.forEach(function (job) {
      var scope = inferJobScope(job);
      var st = inferJobState(job);
      if (scope === 'Central' || st === 'All India') {
        centralCount++;
      } else {
        stateTotalCount++;
        if (st) {
          byState[st] = (byState[st] || 0) + 1;
        }
      }
    });

    var activeStates = STATES.filter(function (s) { return (byState[s.name] || 0) > 0; }).length;
    return {
      total: list.length,
      central: centralCount,
      stateTotal: stateTotalCount,
      activeStates: activeStates,
      byState: byState
    };
  }

  function findBySlugOrName(value) {
    var low = String(value || '').trim().toLowerCase();
    if (!low) return null;
    return STATES.find(function (s) {
      return s.slug === low || s.name.toLowerCase() === low || s.code.toLowerCase() === low;
    }) || null;
  }

  window.DSStates = {
    STATES: STATES,
    inferJobScope: inferJobScope,
    inferJobState: inferJobState,
    computeCounts: computeCounts,
    findBySlugOrName: findBySlugOrName
  };
})(window);
