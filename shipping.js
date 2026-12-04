(() => {
  const form = document.getElementById('shippingLookupForm');
  const countryInput = document.getElementById('shippingCountry');
  const areaInput = document.getElementById('shippingArea');
  const result = document.getElementById('shippingLookupResult');
  const quoteLink = document.getElementById('shippingLookupQuote');

  if (!form || !countryInput || !areaInput || !result || !quoteLink) return;

  const normalize = value => String(value || '')
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();

  const africanCountries = new Set([
    'algeria', 'angola', 'benin', 'botswana', 'burkina faso', 'burundi',
    'cabo verde', 'cameroon', 'central african republic', 'chad', 'comoros',
    "cote d'ivoire", 'democratic republic of the congo', 'djibouti', 'egypt',
    'equatorial guinea', 'eritrea', 'eswatini', 'ethiopia', 'gabon', 'the gambia',
    'guinea', 'guinea-bissau', 'kenya', 'lesotho', 'liberia', 'libya',
    'madagascar', 'malawi', 'mali', 'mauritania', 'mauritius', 'morocco',
    'mozambique', 'namibia', 'niger', 'nigeria', 'republic of the congo',
    'rwanda', 'sao tome and principe', 'senegal', 'seychelles', 'sierra leone',
    'somalia', 'south africa', 'south sudan', 'sudan', 'tanzania', 'togo',
    'tunisia', 'uganda', 'zambia', 'zimbabwe'
  ]);

  const routes = {
    ghana: {
      carrier: 'Local delivery rider / courier',
      estimate: '2–5 business days from order placement',
      charge: 'Agreed and paid directly to the rider',
      message: 'KTIMES does not collect the Ghana delivery fee. Ask us to connect you with the assigned rider; the rider will confirm the amount and collect it directly from you.',
      quoteLabel: 'Ask KTIMES to connect me to a rider'
    },
    africa: {
      carrier: 'Regional courier or air-forwarder',
      estimate: '4–7 business days from order placement',
      charge: 'Agreed and paid directly to the carrier',
      message: 'The regional carrier will confirm its destination-based fee and payment method directly with you. KTIMES does not collect the delivery fee.',
      quoteLabel: 'Ask KTIMES to connect me to a carrier'
    },
    international: {
      carrier: 'DHL Express or approved air-forwarder',
      estimate: '4–11 business days from order placement',
      charge: 'Agreed and paid directly to DHL / forwarder',
      message: 'DHL or the approved forwarder will confirm the destination-specific fee and payment method directly with you, then collect the delivery charge. KTIMES does not collect it.',
      quoteLabel: 'Ask KTIMES to connect me to DHL'
    }
  };

  let areaSuggestionsForGhana = normalize(countryInput.value) === 'ghana';

  function updateAreaSuggestions() {
    const isGhana = normalize(countryInput.value) === 'ghana';
    if (isGhana !== areaSuggestionsForGhana) areaInput.value = '';
    areaSuggestionsForGhana = isGhana;

    if (isGhana) {
      areaInput.setAttribute('list', 'ghanaRegions');
      areaInput.placeholder = 'Search a Ghana region or enter a city';
    } else {
      areaInput.removeAttribute('list');
      areaInput.placeholder = 'Enter city, region or postal code';
    }
  }

  countryInput.addEventListener('input', updateAreaSuggestions);

  form.addEventListener('submit', event => {
    event.preventDefault();
    const country = countryInput.value.trim();
    const area = areaInput.value.trim();
    if (!country) {
      countryInput.focus();
      return;
    }

    const normalizedCountry = normalize(country);
    const route = normalizedCountry === 'ghana'
      ? routes.ghana
      : africanCountries.has(normalizedCountry)
        ? routes.africa
        : routes.international;

    document.getElementById('shippingDestination').textContent =
      area ? `${area}, ${country}` : country;
    document.getElementById('shippingCarrier').textContent = route.carrier;
    document.getElementById('shippingEstimate').textContent = route.estimate;
    document.getElementById('shippingCharge').textContent = route.charge;
    document.getElementById('shippingLookupMessage').textContent = route.message;
    document.getElementById('shippingQuoteActionLabel').textContent = route.quoteLabel;

    const request = [
      'Hello KTIMES, please connect me directly with the delivery carrier so we can arrange the delivery fee and payment.',
      `Country: ${country}`,
      area ? `Region, city or postal code: ${area}` : '',
      `Suggested carrier: ${route.carrier}`,
      'Please keep the carrier delivery fee separate from my KTIMES item payment.'
    ].filter(Boolean).join('\n');
    quoteLink.href = `https://wa.me/233557584205?text=${encodeURIComponent(request)}`;
    result.hidden = false;
  });

  updateAreaSuggestions();
})();
