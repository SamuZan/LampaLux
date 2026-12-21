// I test controllano i testi italiani (it.json, la lingua di riferimento). Nei test con jsdom il
// browser simulato ha la lingua "en-US": la scelta si salva qui, prima che i test importino l'app.
if (typeof window !== 'undefined') window.localStorage.setItem('lampalux-lingua', 'it');
