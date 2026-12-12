/*
 * The planner's words in English and Spanish. The language follows the phone: the Android app passes on the app's
 * own language (which can be set apart from the phone's on Android 13 and later), and the browser its first
 * language. Spanish of any region gets Spanish; everything else gets English.
 *
 *   T('Trip total')                          the phrase in the current language (English is the key)
 *   T('Paid in {cur}, no fees', { cur })     with its blanks filled in
 *   n(3, 'night')                            a count and its noun: "3 nights", "3 noches"
 *   currencyName('COP', 'Colombian Peso')    the currency's name in the current language, where the system knows it
 *
 * Amounts keep Nova's digits (1,250,000.5) in both languages. Names you type (trips, costs) stay as typed.
 * Loaded by the page and by Node's tests (tests/i18n.test.js checks every phrase has its Spanish).
 */
(function (root) {
  const ES = {
    // pages and the tab bar
    'Trip planner': 'Planeador de viajes',
    'Plan': 'Plan', 'Summary': 'Resumen', 'Trips': 'Viajes', 'Rates': 'Tasas', 'Pages': 'Páginas',

    // categories (js/data.js)
    'Flights': 'Vuelos', 'Stays': 'Alojamiento', 'Food & drink': 'Comida y bebida', 'Getting around': 'Transporte',
    'Experiences': 'Experiencias', 'Travel insurance': 'Seguro de viaje',

    // the rows the calculation adds (js/model.js)
    'Seats': 'Asientos', 'Checked bags': 'Maletas de bodega', 'Cabin bag': 'Equipaje de mano', 'Nights': 'Noches',
    'Cleaning': 'Limpieza', 'Service fee': 'Tarifa de servicio', 'Taxes': 'Impuestos', 'Service and tips': 'Servicio y propinas',

    // stay platforms (js/data.js)
    'Airbnb': 'Airbnb', 'Booking.com': 'Booking.com', 'Hotel': 'Hotel',
    'Once per stay, about 40% of a night': 'Una vez por estadía, cerca del 40% de una noche',
    "Airbnb's fee is in the host's price now": 'La tarifa de Airbnb ya va en el precio del anfitrión',
    'Type a fee only if your booking shows one.': 'Escribe una tarifa solo si tu reserva la muestra.',
    "Lodging taxes in the US average 15.5%": "Los impuestos de alojamiento en EE. UU. promedian 15.5%",
    "Panama's 10% tourism tax": "El impuesto de turismo del 10% de Panamá",
    "GST or HST and a city accommodation tax, about 16%": "GST o HST y un impuesto municipal de alojamiento, cerca del 16%",
    "16% VAT and a state lodging tax of 3% to 6%": "IVA del 16% y un impuesto estatal de hospedaje del 3% al 6%",
    "VAT is in the price; cities add a tax a person a night, about €2 to €10": "El IVA va en el precio; las ciudades suman un impuesto por persona por noche, de unos 2 € a 10 €",
    "VAT is in the price; towns add a tax a person a night, about CHF 3": "El IVA va en el precio; los pueblos suman un impuesto por persona por noche, cerca de 3 CHF",
    "VAT is in the price": "El IVA va en el precio",
    "VAT is in the price; Prague adds 50 CZK a person a night": "El IVA va en el precio; Praga suma 50 CZK por persona por noche",
    "VAT is in the price; Budapest's tourist tax is 4%": "El IVA va en el precio; el impuesto turístico de Budapest es del 4%",
    "VAT is in the price; a 2% accommodation tax is added": "El IVA va en el precio; se suma un impuesto de alojamiento del 2%",
    "Consumption tax is in the price; cities add ¥100 to ¥1,000 a person a night": "El impuesto al consumo va en el precio; las ciudades suman de ¥100 a ¥1,000 por persona por noche",
    "GST is in the price": "El GST va en el precio",
    "Rates come before the 10% service charge and 9% GST": "Las tarifas no incluyen el 10% de servicio ni el 9% de GST",
    "19% VAT, charged to residents": "IVA del 19%, para residentes",
    "No VAT for visitors from abroad": "Sin IVA para visitantes del exterior",
    "18% IGV, charged to residents": "IGV del 18%, para residentes",
    "No IGV for tourists from abroad": "Sin IGV para turistas del exterior",
    "No VAT for tourists from abroad paying in dollars": "Sin IVA para turistas del exterior que pagan en dólares",
    "21% VAT, charged to residents": "IVA del 21%, para residentes",
    "Tourists from abroad paying by card get the VAT back": "A los turistas del exterior que pagan con tarjeta se les devuelve el IVA",
    "10% VAT, charged to residents": "IVA del 10%, para residentes",
    "18% ITBIS and the 10% service charge": "ITBIS del 18% y el 10% de servicio",
    "Costa Rica's 13% VAT": "El IVA del 13% de Costa Rica",
    "12% VAT and the 10% tourism tax": "IVA del 12% y el 10% de impuesto de turismo",
    "The estimate follows the trip's currency, {cur}; type the rate and the city tax you see to replace it.": "La estimación sigue la moneda del viaje, {cur}; escribe la tasa y el impuesto municipal que veas para reemplazarla.",
    'Occupancy taxes Airbnb collects': 'Impuestos de ocupación que cobra Airbnb',
    'Some apartments charge it once, about 15% of a night': 'Algunos apartamentos la cobran una vez, cerca del 15% de una noche',
    'No guest fee': 'Sin tarifa de huésped',
    'VAT and city tax not in the shown price': 'IVA e impuesto municipal que no están en el precio mostrado',
    'Housekeeping is included': 'La limpieza está incluida',
    'No service fee': 'Sin tarifa de servicio',
    'VAT, sales and city taxes at the desk': 'IVA, impuestos de venta y municipales en la recepción',

    // airlines' home countries (js/data.js)
    'Canada': 'Canadá', 'Chile': 'Chile', 'Brazil': 'Brasil', 'Peru': 'Perú', 'Colombia': 'Colombia',
    'Dominican Republic': 'República Dominicana', 'France': 'Francia', 'Germany': 'Alemania', 'Hungary': 'Hungría',
    'Ireland': 'Irlanda', 'Mexico': 'México', 'Netherlands': 'Países Bajos', 'Panama': 'Panamá', 'Portugal': 'Portugal',
    'Qatar': 'Catar', 'Spain': 'España', 'Türkiye': 'Turquía', 'United Arab Emirates': 'Emiratos Árabes Unidos',
    'United Kingdom': 'Reino Unido', 'United States': 'Estados Unidos', 'Another airline': 'Otra aerolínea',

    // the sample trip and a new trip's first costs (js/data.js)
    'Europe': 'Europa', 'New trip': 'Viaje nuevo', 'Tickets': 'Tiquetes', 'Breakfast': 'Desayuno', 'Lunch': 'Almuerzo',
    'Coffee and snacks': 'Café y snacks', 'Dinner': 'Cena', 'Airport to the stay': 'Del aeropuerto al alojamiento',
    'Out and back each day': 'Ida y vuelta cada día', 'Stay to the airport': 'Del alojamiento al aeropuerto',
    'Day trip by train': 'Paseo de un día en tren', 'Second day trip': 'Segundo paseo de un día',
    'Short train ride': 'Trayecto corto en tren', 'Airport transfers': 'Traslados al aeropuerto', ' (copy)': ' (copia)',

    // times
    'never': 'nunca', 'just now': 'justo ahora', '{n} min ago': 'hace {n} min', '{n} h ago': 'hace {n} h',

    // the plan
    'Your trips': 'Tus viajes', 'Rename or manage this trip': 'Renombrar o administrar este viaje', 'saved': 'guardado',
    'Trip total': 'Total del viaje', '{a} a person · {b} a day': '{a} por persona · {b} por día',
    'Where the money goes: {list}': 'A dónde va el dinero: {list}',
    'People': 'Personas', 'Days': 'Días', 'Currency': 'Moneda',
    'Bags {amount}: a second bag becomes a first': 'Maletas {amount}: una segunda maleta pasa a ser primera',
    'One person fewer': 'Una persona menos', 'One more person': 'Una persona más',
    'One day fewer': 'Un día menos', 'One more day': 'Un día más',
    'Trip currency: {cur}. Change': 'Moneda del viaje: {cur}. Cambiar', 'Home currency': 'Moneda local', ' · yours': ' · la tuya',
    'Change': 'Cambiar',
    '~ marks an estimate from typical airline and platform fees: tap it to put in the real price. Switching a section between {home} and {trip} converts its prices at the market rate, so only the fee changes.':
      '~ marca un estimado con tarifas típicas de aerolíneas y plataformas: tócalo para poner el precio real. Al cambiar una sección entre {home} y {trip}, sus precios se convierten a la tasa del mercado, así que solo cambia la comisión.',
    'Paid in {cur}': 'Pagado en {cur}', 'Card': 'Tarjeta', 'Cash': 'Efectivo', 'Add a cost': 'Agregar un gasto',
    'No rate for {cur} yet': 'Aún no hay tasa para {cur}',
    '{amount} in cash at {rate}': '{amount} en efectivo a {rate}',
    '{amount} in cash at {rate}, via dollars': '{amount} en efectivo a {rate}, con dólares',
    '{amount} in cash at the market rate': '{amount} en efectivo a la tasa del mercado',
    '{amount} in cash at the market rate, via dollars': '{amount} en efectivo a la tasa del mercado, con dólares',
    '{amount} + {pct}% card fee': '{amount} + {pct}% de comisión de tarjeta',
    '{amount}, no fees': '{amount}, sin comisiones', 'Paid in {cur}, no fees': 'Pagado en {cur}, sin comisiones',
    'Share of the trip': 'Parte del viaje', 'Subtotal': 'Subtotal',
    'Set the cash rate': 'Poner la tasa del efectivo', 'What is the card fee?': '¿Qué es la comisión de tarjeta?',
    'Your own fees': 'Tus propias tarifas', 'Low cost': 'Bajo costo', 'Full service': 'Servicio completo',
    'long-haul': 'largo recorrido', 'short-haul': 'corto recorrido', 'round trip': 'ida y vuelta', 'one way': 'solo ida',
    ', {stops} each way': ', {stops} por trayecto', ', direct': ', directo',
    '{kind} · {route} {shape}{stops}': '{kind} · {shape} de {route}{stops}',
    'Untitled cost': 'Gasto sin nombre', ', once': ', una vez', 'Tap to set a price': 'Toca para poner un precio',
    'None chosen: assigned free at check-in': 'Ninguno elegido: se asigna gratis en el check-in',
    'Extra legroom': 'Espacio extra', 'Standard': 'Estándar',
    '{seat}, {price} a flight · {flights} × {people}': '{seat}, {price} por vuelo · {flights} × {people}',
    'None checked': 'Ninguna en bodega', 'both ways': 'ida y vuelta',
    '{price} a way · {legs} × {people}': '{price} por trayecto · {legs} × {people}',
    'Personal item only (a cabin bag is ~{price} a way)': 'Solo artículo personal (el equipaje de mano cuesta ~{price} por trayecto)',
    '{price} a night for {people} × {nights}': '{price} por noche para {people} × {nights}', 'Tap to set the price a night': 'Toca para poner el precio por noche',
    'Your price, once per stay': 'Tu precio, una vez por estadía',
    '{pct}% of nights and cleaning · {note}': '{pct}% de noches y limpieza · {note}',
    ' + city tax {price} a person a night': ' + impuesto municipal de {price} por persona por noche',
    '{pct}% on food and drink': '{pct}% sobre comida y bebida',

    // the summary
    'Add a price and the ring fills in': 'Agrega un precio y el anillo se llena',
    '{pct} · {amount} a person': '{pct} · {amount} por persona', ' (market)': ' (mercado)',
    'Where the money goes on {name}': 'A dónde va la plata en {name}',
    "Donut chart of the trip's costs: {list}": 'Gráfico de dona con los gastos del viaje: {list}',
    'Tap a slice, or a category, to see just that part; tap it again for the whole trip. The ring runs clockwise from the top, flights first.':
      'Toca una porción, o una categoría, para ver solo esa parte; tócala de nuevo para ver todo el viaje. El anillo va en el sentido del reloj desde arriba, primero los vuelos.',
    'Each category gets its own colour on the ring.': 'Cada categoría tiene su propio color en el anillo.',
    'Per traveller': 'Por viajero', 'A person': 'Por persona', 'A day': 'Por día',
    'for {days}': 'por {days}', 'for {people}': 'para {people}',
    'Nothing priced yet': 'Aún no hay precios',
    'Buy about {amount} in cash before you go, or take it out there.': 'Compra unos {amount} en efectivo antes de irte, o sácalos allá.',
    "Take about {usd} in cash and change it there for the {amount} you'll spend.":
      'Lleva unos {usd} en efectivo y cámbialos allá por los {amount} que vas a gastar.',
    "Take dollars in cash and change them there for the {amount} you'll spend.":
      'Lleva dólares en efectivo y cámbialos allá por los {amount} que vas a gastar.',

    // trips
    'Open {name}': 'Abrir {name}', 'saved {when}': 'guardado {when}', 'Duplicate {name}': 'Duplicar {name}',
    'Delete {name}': 'Eliminar {name}', '{trips} saved on this device': '{trips} guardados en este dispositivo',
    'Tap a trip to plan it. Each one keeps its own people, days, currency and costs; totals here are in {home}.':
      'Toca un viaje para planearlo. Cada uno guarda sus propias personas, días, moneda y gastos; aquí los totales están en {home}.',
    'Saved trips': 'Viajes guardados',
    'Backing up…': 'Copiando…', 'Backed up': 'Copia hecha', 'Set up Google Drive backup': 'Configurar la copia en Google Drive',
    "Couldn't back up": 'No se pudo hacer la copia', 'Backup settings': 'Ajustes de copia', 'Backup file': 'Archivo de copia', 'Save a backup': 'Guardar una copia',
    'Restore from a file': 'Restaurar un archivo',
    'Backups to Google Drive run in the Android app. Here, keep a backup file instead.':
      'Las copias en Google Drive funcionan en la app de Android. Aquí, guarda un archivo de copia.',
    'A backup file holds every trip, with its people, days, currency and costs. Restoring one adds its trips to the ones on this phone.':
      'Un archivo de copia tiene todos los viajes, con sus personas, días, moneda y costos. Al restaurarlo, sus viajes se suman a los de este teléfono.',

    // rates
    'Exchange rates': 'Tasas de cambio',
    "Worldly's own rates from 2 Dec, until the first live answer": 'Las tasas propias de Worldly del 2 de dic., hasta la primera respuesta en vivo',
    'Daily rates from {source}{date} · checked {when}': 'Tasas diarias de {source}{date} · revisadas {when}',
    "From the same sources as Worldly's converter": 'De las mismas fuentes que el conversor de Worldly',
    'Totals add up in it, and what you pay in it carries no fee.': 'Los totales se suman en ella, y lo que pagas en ella no tiene comisión.',
    'This trip': 'Este viaje', 'Rate used': 'Tasa usada', 'Market': 'Mercado', 'Your own': 'La tuya',
    '1 {cur} in {home}': '1 {cur} en {home}', 'As your bank quotes it (market {rate})': 'Como te la da tu banco (mercado {rate})',
    'Your rate': 'Tu tasa',
    "Your rate is used for card payments, with the card fee on top. Cash uses the exchange house's rate below.":
      'Tu tasa se usa para los pagos con tarjeta, más la comisión de tarjeta. El efectivo usa la tasa de la casa de cambio, abajo.',
    "Market: the mid-market rate, as Worldly shows it. Card payments add your bank's fee; cash uses the exchange house's rate below.":
      'Mercado: la tasa media del mercado, como la muestra Worldly. Los pagos con tarjeta suman la comisión de tu banco; el efectivo usa la tasa de la casa de cambio, abajo.',
    'Card fee': 'Comisión de tarjeta', "Your bank's fee": 'La comisión de tu banco',
    'Added to card purchases in another currency': 'Se suma a las compras con tarjeta en otra moneda',
    'Card fee, percent': 'Comisión de tarjeta, en porcentaje', 'Live data': 'Datos en vivo', 'Wise live rate': 'Tasa en vivo de Wise',
    'Mid-market {cur} right now · {when}': '{cur} a tasa media ahora mismo · {when}',
    "Wise didn't answer this page, so the daily rate is used": 'Wise no le respondió a esta página, así que se usa la tasa diaria',
    'Last refresh': 'Última actualización', '{error}. The last rates stay in use.': '{error}. Se siguen usando las últimas tasas.',
    'Daily rates': 'Tasas diarias', 'no answer': 'sin respuesta',
    "Rates are free and need no account: Wise's live feed, then fawazahmed0's currency-api, then open.er-api.com. They're checked at most once an hour; Refresh asks now.":
      'Las tasas son gratis y no necesitan cuenta: la de Wise en vivo, luego currency-api de fawazahmed0 y luego open.er-api.com. Se revisan como mucho una vez por hora; Actualizar las pide ya.',
    'the same as the market': 'igual que el mercado', '+{pct} over the market': '+{pct} sobre el mercado',
    '−{pct} under the market': '−{pct} bajo el mercado',
    '{cur} at home': '{cur} en casa', 'Buy {cur} at home': 'Comprar {cur} en casa', 'Change there': 'Cambiar allá',
    'Dollars': 'Dólares', 'Change dollars into {cur} there': 'Cambiar dólares a {cur} allá',
    'Take dollars and change them into {cur} there': 'Llevar dólares y cambiarlos a {cur} allá',
    '{name}, in {unit}': '{name}, en {unit}', '1 {cur} costs': '1 {cur} cuesta',
    'What the exchange house sells it for · {over} ({market})': 'Lo que cobra la casa de cambio · {over} ({market})',
    'What the exchange house sells it for (its "sell" rate) · market {market}': 'Lo que cobra la casa de cambio (su tasa de "venta") · mercado {market}',
    '1 USD at home costs': '1 USD en casa cuesta',
    'What an exchange house at home sells a dollar for · market {rate}': 'Lo que cobra una casa de cambio en casa por un dólar · mercado {rate}',
    '1 USD there gives': '1 USD allá da',
    'The {cur} an exchange house there gives for a dollar (its "buy" rate) · market {rate}':
      'Los {cur} que da una casa de cambio allá por un dólar (su tasa de "compra") · mercado {rate}',
    'So 1 {cur} costs you': 'Entonces 1 {cur} te cuesta',
    'At the market rate, until you type the rates above': 'A la tasa del mercado, hasta que escribas las tasas de arriba',
    'This trip is in {home}, so its cash needs no exchange.': 'Este viaje es en {home}, así que su efectivo no necesita cambio.',
    ' Until you do, the market rate is used, and real cash usually costs a little more.':
      ' Mientras tanto se usa la tasa del mercado, y el efectivo real suele costar un poco más.',
    'Type what a dollar costs at home and how many {cur} it gets there; the planner works out what each {cur} costs you.':
      'Escribe cuánto cuesta un dólar en casa y cuántos {cur} da allá; el planeador calcula cuánto te cuesta cada {cur}.',
    "Type the rate on the exchange house's board for {cur}. Every section paid in cash uses it.":
      'Escribe la tasa del tablero de la casa de cambio para {cur}. Todas las secciones pagadas en efectivo la usan.',
    'How cash and card compare': 'Cómo se comparan efectivo y tarjeta', "Today's rate for 1 {cur} each way": 'La tasa de hoy para 1 {cur} de cada forma',
    'How you get cash for {name}. ': 'Cómo consigues efectivo para {name}. ',

    // dialogs
    'Done': 'Listo', 'OK': 'OK', 'New cost': 'Gasto nuevo', 'What it is': 'Qué es',
    'Lunch, museum pass, ferry…': 'Almuerzo, entrada al museo, ferry…', 'Price': 'Precio', "Who it's for": 'Para quién es',
    'The group': 'El grupo', 'Each person': 'Cada persona', 'How often': 'Cada cuánto', 'Once': 'Una vez',
    'Every day': 'Cada día', 'Every night': 'Cada noche', 'Times': 'Veces', 'How many of it': 'Cuántos',
    'How many each day': 'Cuántos cada día', 'How many each night': 'Cuántos cada noche', 'Fewer': 'Menos', 'More': 'Más',
    'Delete this cost': 'Eliminar este gasto', ' · short-haul only': ' · solo corto recorrido', 'Airline': 'Aerolínea',
    'Seat and bag fees follow it': 'Las tarifas de asientos y maletas dependen de ella', 'Search': 'Buscar',
    'Search airlines': 'Buscar aerolíneas',
    'No airline by that name. Choose "Another airline" and type its fees.': 'No hay una aerolínea con ese nombre. Elige "Otra aerolínea" y escribe sus tarifas.',
    'Type its seat and bag prices yourself': 'Escribe tú los precios de asientos y maletas', 'Change airline': 'Cambiar aerolínea',
    'Your own seat and bag prices': 'Tus propios precios de asientos y maletas', 'tap to change': 'toca para cambiar',
    'Route': 'Ruta', 'Short-haul': 'Corto recorrido', 'Long-haul': 'Largo recorrido', 'Journey': 'Viaje',
    'One way': 'Solo ida', 'Round trip': 'Ida y vuelta', 'Stops each way': 'Escalas por trayecto', 'Direct': 'Directo',
    '1 stop': '1 escala', '2 stops': '2 escalas',
    'Seats are paid on every flight, bags once each way. Long-haul: across an ocean, roughly six hours or more.':
      'Los asientos se pagan en cada vuelo; las maletas, una vez por trayecto. Largo recorrido: cruzando un océano, unas seis horas o más.',
    '{airline} flies short-haul only, so its short-haul fees apply.': '{airline} solo vuela corto recorrido, así que aplican sus tarifas de corto recorrido.',
    'Fees are typical for the cheapest economy fare and vary by route and date.':
      'Las tarifas son las típicas de la tarifa económica más barata y cambian según la ruta y la fecha.',
    'Seat': 'Asiento', 'None': 'Ninguno',
    'The airline assigns a seat free at check-in. Families may not sit together.':
      'La aerolínea asigna un asiento gratis en el check-in. Puede que las familias no queden juntas.',
    'Your price a seat, per flight': 'Tu precio por asiento, por vuelo',
    "Leave it empty to use {airline}'s typical extra legroom seat, ~{price}.": 'Déjalo vacío para usar el asiento típico con más espacio de {airline}, ~{price}.',
    "Leave it empty to use {airline}'s typical standard seat, ~{price}.": 'Déjalo vacío para usar el asiento estándar típico de {airline}, ~{price}.',
    'No seat fees': 'Sin costos de asiento', 'Bags': 'Maletas', 
    "{bags}, one each · {price} a bag, each way · {legs}": "{bags}, una cada uno · {price} por maleta, por trayecto · {legs}",
    "{bags} · {first} first at {p1}, {second} second at {p2}, each way · {legs}": "{bags} · {first} como primera a {p1}, {second} como segunda a {p2}, por trayecto · {legs}",
    "{people} with one each": "{people} con una cada uno",
    "{people} with two each": "{people} con dos cada uno",
    "{two} with two, {one} with one": "{two} con dos, {one} con una",
    "Checked bags, for everyone": "Maletas de bodega, para todos",
    "One bag fewer": "Una maleta menos",
    "One more bag": "Una maleta más",
    "Bags are shared out one a person first: an airline's dearer second-bag price is only for a person's second bag, so it starts past {people}. Two each at most.": "Las maletas se reparten primero una por persona: la tarifa más cara de segunda maleta es solo para la segunda maleta de una persona, así que empieza después de {people}. Dos por persona como máximo.",
    "First bag, each way": "Primera maleta, por trayecto",
    "A person's second bag, each way": "Segunda maleta de una persona, por trayecto",
    "All the bags, each way × {legs}": "Todas las maletas, por trayecto × {legs}",
    'On board': 'A bordo',
    'Personal item': 'Artículo personal', 'Your price for the cabin bag, each way': 'Tu precio por el equipaje de mano, por trayecto',
    "A cabin bag is included with {airline}'s cheapest fare.": 'El equipaje de mano está incluido en la tarifa más barata de {airline}.',
    'No bag fees': 'Sin costos de maletas',
    'Price a night, for {people}': 'Precio por noche, para {people}', 'For {people}': 'Para {people}',
    'For other numbers of people': 'Para otro número de personas',
    "The plan uses the price for the trip's people. For other numbers it estimates the way most hosts charge: the price covers {n} guests, and each guest past them adds about {pct} of a night. Type the prices you see to replace the estimates; with two typed, it follows the step between them.":
      'El plan usa el precio para las personas del viaje. Para otros números lo estima como cobran la mayoría de los anfitriones: el precio cubre {n} huéspedes y cada huésped de más suma cerca del {pct} de una noche. Escribe los precios que veas para reemplazar las estimaciones; con dos escritos, sigue la diferencia entre ellos.',
    "Airbnb's price a night changes with the number of guests you search for": 'El precio por noche de Airbnb cambia con el número de huéspedes que buscas',
    'Rooms are priced for the guests you search for; more people can mean a dearer room': 'Las habitaciones tienen precio según los huéspedes que buscas; más personas pueden significar una habitación más cara',
    "A room's price depends on how many people stay in it; more can mean a bigger room": 'El precio de una habitación depende de cuántas personas se quedan; más personas pueden significar una habitación más grande',
    "The trip's {nights}": 'Las {nights} del viaje',
    'Yours · the trip has {nights}': 'Las tuyas · el viaje tiene {nights}', 'One night fewer': 'Una noche menos',
    'One more night': 'Una noche más', "Follow the trip's nights": 'Seguir las noches del viaje',
    'Cleaning fee, once per stay': 'Tarifa de limpieza, una vez por estadía', ': ~{price} here': ': ~{price} aquí',
    "Leave it empty to use the estimate, or type the listing's fee.": 'Déjalo vacío para usar el estimado, o escribe la tarifa del anuncio.',
    'Your price': 'Tu precio', 'Estimate': 'Estimado', 'Of nights and cleaning': 'De noches y limpieza',
    "up to {pct}% where it's charged. Some listings already include it in the price; type 0 for those.":
      'hasta {pct}% donde se cobra. Algunos anuncios ya la incluyen en el precio; para esos escribe 0.',
    '{pct}% of {amount}': '{pct}% de {amount}', 'Tax rate, on nights and cleaning': 'Tasa de impuestos, sobre noches y limpieza',
    'City tax, a person a night': 'Impuesto municipal, por persona por noche',
    'about {pct}% on average. Many European cities add a city tax of 1 to 10 euros a person a night; type it if you know it.':
      'cerca de {pct}% en promedio. Muchas ciudades europeas suman un impuesto municipal de 1 a 10 euros por persona por noche; escríbelo si lo sabes.',
    ' + city tax': ' + impuesto municipal', 'On top of food and drink': 'Sobre la comida y la bebida',
    "The workbook's service fee: 10% is usual where service isn't in the price. Type 0 where it is.":
      'El cargo por servicio del libro: lo usual es 10% donde el servicio no está en el precio. Escribe 0 donde sí lo está.',
    'Trip currency': 'Moneda del viaje', 'What you pay in there': 'En la que pagas allá', 'What totals add up in': 'En la que se suman los totales',
    'Search currencies': 'Buscar monedas', 'No currency by that name.': 'No hay una moneda con ese nombre.',
    'Trip': 'Viaje', 'Name': 'Nombre', 'Where to?': '¿A dónde?', 'Duplicate': 'Duplicar', 'Delete': 'Eliminar',
    // the summary: what one more adds, the split, and the two lists
    'What one more adds, and the money there': 'Lo que suma uno más, y el dinero allá', '{cur} · {what} in all': '{cur} · {what} en total',
    'Paid before you go {a}, spent there {b}': 'Pagado antes de viajar {a}, gastado allá {b}',
    'Spending money there': 'Dinero para gastar allá', '{amount} a person a day': '{amount} por persona al día',
    '{a} a day for {people} · {b} for {days}': '{a} al día para {people} · {b} en {days}', '{b} for {days}': '{b} en {days}',
    'Before you go': 'Antes de viajar', 'Booked from home': 'Reservado desde casa', "While you're there": 'Durante el viaje',
    'Card, in {cur} · no fees': 'Tarjeta, en {cur} · sin comisiones', 'Cash, in {cur} · no fees': 'Efectivo, en {cur} · sin comisiones',
    '{amount} a day': '{amount} al día', '{amount} a night': '{amount} por noche', '{amount} a person': '{amount} por persona',
    'card, +{pct}% fee': 'tarjeta, +{pct}% de comisión', 'card, no fees': 'tarjeta, sin comisiones', 'cash, no fees': 'efectivo, sin comisiones',
    'cash at {rate}': 'efectivo a {rate}', 'cash, via dollars': 'efectivo, con dólares',
    // the plan's total, the sections' parts and the summary's bar
    'In {cur}': 'En {cur}', 'Show totals in {cur}': 'Mostrar los totales en {cur}', ' · market rate': ' · tasa del mercado',
    'Price in': 'Precio en', 'Paid by': 'Pago con', 'Other': 'Otros', 'Costs in this section: {list}': 'Gastos de esta sección: {list}',
    'Add a price and the bar fills in': 'Agrega un precio y la barra se llena',
    'Delete trip': 'Eliminar viaje', '{name} and all its costs will be gone from this device.': '{name} y todos sus gastos se borrarán de este dispositivo.',
    'Keep it': 'Conservarlo', 'Market rate': 'Tasa del mercado', 'The mid-market rate': 'La tasa media del mercado',
    ' (your own)': ' (la tuya)', 'By card': 'Con tarjeta', '+{pct} card fee': '+{pct} de comisión de tarjeta',
    'In cash, via dollars': 'En efectivo, con dólares', 'In cash': 'En efectivo',
    'At the market rate until you type yours': 'A la tasa del mercado hasta que escribas la tuya',
    'What 1 {cur} costs you each way, today.': 'Lo que te cuesta 1 {cur} de cada forma, hoy.',
    'What paying by card abroad costs': 'Lo que cuesta pagar con tarjeta afuera',
    'Paying by card abroad, your bank converts at about the market rate and adds its foreign transaction fee, usually 1–3% (some cards charge nothing). If a shop or ATM offers to charge you in your own currency, say no: their rate is usually worse.':
      'Al pagar con tarjeta afuera, tu banco convierte a más o menos la tasa del mercado y suma su comisión por transacciones en el exterior, por lo general 1–3% (algunas tarjetas no cobran nada). Si una tienda o un cajero te ofrece cobrarte en tu propia moneda, di que no: su tasa suele ser peor.',
    "Set your bank's fee on the Rates page. It only applies to card payments in {cur}; payments in {home} cost nothing extra.":
      'Pon la comisión de tu banco en la página Tasas. Solo aplica a los pagos con tarjeta en {cur}; los pagos en {home} no cuestan nada extra.',
    'another currency': 'otra moneda', 'Cash rate': 'Tasa del efectivo', 'What {cur} in cash costs you': 'Lo que te cuestan los {cur} en efectivo',
    'What cash costs you': 'Lo que te cuesta el efectivo', 'Dollars, changed there': 'Dólares, cambiados allá',
    "The exchange house's rate": 'La tasa de la casa de cambio',
    'You buy dollars at home and change them into {cur} there. Type what a dollar costs at home and how many {cur} it gets you there (the "buy" rate for dollars on their board).':
      'Compras dólares en casa y los cambias a {cur} allá. Escribe cuánto cuesta un dólar en casa y cuántos {cur} te dan por él allá (la tasa de "compra" de dólares en su tablero).',
    'Exchange houses sell cash for a little more than the market rate and keep the difference. Type the rate on their board (the "sell" rate{for}), and every section paid in cash uses it.':
      'Las casas de cambio venden el efectivo un poco por encima de la tasa del mercado y se quedan con la diferencia. Escribe la tasa de su tablero (la tasa de "venta"{for}) y todas las secciones pagadas en efectivo la usan.',
    ' for {cur}': ' de {cur}',
    "Type this airline's seat and bag prices in Seats and Bags.": 'Escribe los precios de asientos y maletas de esta aerolínea en Asientos y Maletas.',
    'Included': 'Incluido', 'Each way': 'Por trayecto', 'Each flight': 'Por vuelo', 'First checked bag': 'Primera maleta de bodega',
    'Second checked bag': 'Segunda maleta de bodega', 'Standard seat': 'Asiento estándar',
    'Refreshing': 'Actualizando', 'Refresh': 'Actualizar', 'Imported': 'Importado', '{trips} added to this device.': '{trips} agregados a este dispositivo.',
    "Couldn't import": 'No se pudo importar',
    "That file isn't a trip backup. Save one on the Trips page and try it again.":
      'Ese archivo no es una copia de seguridad de viajes. Guarda una en la página Viajes e inténtalo de nuevo.',

    // Google Drive backups (the Android app)
    'Google Drive backup': 'Copia en Google Drive', 'Google Drive': 'Google Drive', 'Working…': 'Trabajando…',
    'Not connected. Connect it once, then backups run on their own.': 'Sin conectar. Conéctalo una vez y las copias se hacen solas.',
    "Couldn't connect: {e}": 'No se pudo conectar: {e}', 'Last try failed: {e}': 'Falló el último intento: {e}', 'Last backup {when} · {size}': 'Última copia {when} · {size}',
    'No backup yet': 'Aún no hay copias', 'Off': 'Nunca', 'Daily': 'Diaria', 'Weekly': 'Semanal', 'Monthly': 'Mensual',
    'Wi-Fi only': 'Solo Wi-Fi', 'Any network': 'Cualquier red', 'Back up now': 'Copiar ahora', 'Restore': 'Restaurar',
    'Disconnect': 'Desconectar', 'Connect Google Drive': 'Conectar Google Drive',
    "Google lets the app into Drive only once it's registered in Google Cloud, a one-time setup (see the README). Register it with these two, exactly:":
      'Google deja entrar a la app a Drive solo cuando está registrada en Google Cloud, algo que se hace una vez (mira el README). Regístrala con estos dos datos, tal cual:',
    'Like a chat app: a copy of every trip goes to your own Google Drive, in a Trip planner folder, as often as you choose. Android also keeps it in its own phone backup.':
      'Como en una app de chat: una copia de cada viaje va a tu propio Google Drive, en una carpeta Trip planner, tan seguido como elijas. Android también la guarda en la copia del teléfono.',
    'From Google Drive': 'Desde Google Drive', 'Restore this backup?': '¿Restaurar esta copia?', 'Cancel': 'Cancelar',
    "It replaces the trips on this phone with the backup's {trips}: {names}.": 'Reemplaza los viajes de este teléfono por los {trips} de la copia: {names}.',
    'Made {when}.': 'Hecha el {when}.', 'Restored': 'Restaurado',
    'Every trip from the backup is on this phone now.': 'Todos los viajes de la copia ya están en este teléfono.',
  };

  /** Count words: [English one, English many, Spanish one, Spanish many]. */
  const NOUNS = {
    day: ['day', 'days', 'día', 'días'], night: ['night', 'nights', 'noche', 'noches'],
    person: ['person', 'people', 'persona', 'personas'], flight: ['flight', 'flights', 'vuelo', 'vuelos'],
    stop: ['stop', 'stops', 'escala', 'escalas'], bag: ['bag', 'bags', 'maleta', 'maletas'], trip: ['trip', 'trips', 'viaje', 'viajes'],
  };

  /** 'es' when the app or the browser is set to Spanish, else 'en'. */
  function detect() {
    try {
      const fromApp = root.TripAndroid && typeof root.TripAndroid.locale === 'function' ? root.TripAndroid.locale() : '';
      const nav = typeof navigator !== 'undefined' ? navigator : {};
      const first = fromApp || (nav.languages && nav.languages[0]) || nav.language || '';
      return /^es(?![a-z])/i.test(String(first).trim()) ? 'es' : 'en'; // es, es-CO, es_419
    } catch (e) {
      return 'en';
    }
  }

  let lang = detect();
  const has = (o, k) => Object.prototype.hasOwnProperty.call(o, k);

  function T(phrase, vars) {
    let out = lang === 'es' && has(ES, phrase) ? ES[phrase] : phrase;
    if (vars) out = out.replace(/\{(\w+)\}/g, (m, k) => (vars[k] != null ? vars[k] : m));
    return out;
  }

  function n(count, noun) {
    const w = NOUNS[noun] || [noun, noun + 's', noun, noun + 's'];
    return `${count} ${w[(lang === 'es' ? 2 : 0) + (count === 1 ? 0 : 1)]}`;
  }

  let names = null;
  function currencyName(code, fallback) {
    if (lang !== 'es') return fallback;
    try {
      names = names || new Intl.DisplayNames(['es'], { type: 'currency' });
      const s = names.of(code);
      return s && s !== code ? s.charAt(0).toUpperCase() + s.slice(1) : fallback;
    } catch (e) {
      return fallback;
    }
  }

  const api = { T, n, currencyName, ES, NOUNS, get lang() { return lang; }, setLang(l) { lang = l === 'es' ? 'es' : 'en'; } };
  root.TripI18n = api;
  if (typeof module !== 'undefined') module.exports = api;
})(typeof window !== 'undefined' ? window : globalThis);
