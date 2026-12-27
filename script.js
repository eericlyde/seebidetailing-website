const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
        const isOpen = navLinks.classList.toggle('active');
        menuToggle.classList.toggle('active');
        document.body.classList.toggle('menu-open', isOpen);
        menuToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
        menuToggle.setAttribute('aria-label', isOpen ? 'Sulge menüü' : 'Ava menüü');
    });

    document.querySelectorAll('.nav-links a, .header-book, .logo').forEach(link => {
        link.addEventListener('click', () => {
            navLinks.classList.remove('active');
            menuToggle.classList.remove('active');
            document.body.classList.remove('menu-open');
            menuToggle.setAttribute('aria-expanded', 'false');
            menuToggle.setAttribute('aria-label', 'Ava menüü');
        });
    });
}


/* BEFORE / AFTER SLIDER */

document.querySelectorAll('.before-after-slider').forEach(slider => {
    const control = slider.querySelector('.slider-control');
    const before = slider.querySelector('.before-image');
    const line = slider.querySelector('.slider-line');
    const handle = slider.querySelector('.slider-handle');

    const updateSlider = () => {
        const value = control.value;

        before.style.clipPath =
            `inset(0 ${100 - value}% 0 0)`;

        line.style.left = value + '%';
        handle.style.left = value + '%';
    };

    control.addEventListener('input', updateSlider);
    updateSlider();
});


/* REVEAL ANIMATION */

const revealItems = document.querySelectorAll('.reveal');

const revealObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
        if (entry.isIntersecting) {
            entry.target.classList.add('visible');
            revealObserver.unobserve(entry.target);
        }
    });
}, {
    threshold: 0,
    rootMargin: '100px 0px'
});

revealItems.forEach(item => {
    item.classList.add('will-reveal');
    revealObserver.observe(item);
});


/* =========================================================
   ONLINE BOOKING
========================================================= */

const BOOKING_API =
    'https://dzqmyuhrsvexjkeckmwa.supabase.co/functions/v1/booking-api';

const DESCRIPTIONS_API =
    'https://dzqmyuhrsvexjkeckmwa.supabase.co/functions/v1/service-descriptions';

const bookingForm = document.querySelector('#booking-form');


if (bookingForm) {

    const mainServicesEl =
        document.querySelector('#booking-main-services');

    const addonServicesEl =
        document.querySelector('#booking-addon-services');

    const dateEl =
        document.querySelector('#booking-date');

    const timeEl =
        document.querySelector('#booking-time');

    const timesEl =
        document.querySelector('#booking-times');

    const durationEl =
        document.querySelector('#booking-duration');

    const totalEl =
        document.querySelector('#booking-total');

    const countEl =
        document.querySelector('#booking-service-count');

    const submitEl =
        document.querySelector('#booking-submit');

    const submitSummaryEl =
        document.querySelector('#booking-submit-summary');

    const statusEl =
        document.querySelector('#booking-status');


    let services = [];
    let selectedTime = '';
    let availabilityRequestId = 0;
    let discountQuote = null;
    let discountPending = false;
    let bookingPending = false;
    const discountBox = document.createElement('div');
    discountBox.className = 'booking-discount';
    discountBox.innerHTML = `
        <label class="booking-field"><span>Sooduskood (valikuline)</span>
            <input id="booking-discount-code" type="text" maxlength="40" autocomplete="off" placeholder="Sisesta sooduskood" style="text-transform:uppercase">
        </label>
        <button type="button" class="btn" id="booking-discount-apply" style="margin-top:8px">Rakenda sooduskood</button>
        <p id="booking-discount-status" class="booking-hint" role="status" aria-live="polite"></p>`;
    totalEl.closest('.booking-summary').before(discountBox);
    const discountInput = discountBox.querySelector('#booking-discount-code');
    const discountButton = discountBox.querySelector('#booking-discount-apply');
    const discountStatus = discountBox.querySelector('#booking-discount-status');
    const enteredDiscount = () => discountInput.value.trim().toUpperCase();
    const discountKey = () => JSON.stringify([currentVehicleType(), selectedSlugs().sort()]);
    const validDiscount = () => discountQuote && discountQuote.code === enteredDiscount() && discountQuote.key === discountKey();
    const discountReady = () => !discountPending && (!enteredDiscount() || validDiscount());


    /* =========================
       HELPERS
    ========================= */

    const money = value =>
        `${Number(value).toLocaleString('et-EE', {minimumFractionDigits: 0, maximumFractionDigits: 2})} €`;


    const durationLabel = minutes => {

        const n = Number(minutes);

        if (n < 60) {
            return `${n} min`;
        }

        const hours = Math.floor(n / 60);
        const mins = n % 60;

        return mins
            ? `${hours} h ${mins} min`
            : `${hours} h`;
    };


    const currentVehicleType = () => {

        return bookingForm.querySelector(
            'input[name="vehicle-type"]:checked'
        )?.value || 'soiduauto';
    };


    const selectedSlugs = () => {

        return [
            ...bookingForm.querySelectorAll(
                '.booking-service input:checked'
            )
        ].map(input => input.value);
    };


    const selectedServices = () => {

        const selected =
            new Set(selectedSlugs());

        return services.filter(service =>
            selected.has(service.slug)
        );
    };


    const servicePrice = (service, vehicle = currentVehicleType()) => {

        if (
            service.fixed_price !== null &&
            service.fixed_price !== undefined
        ) {
            return Number(service.fixed_price);
        }

        return vehicle === 'maastur'
            ? Number(service.suv_price)
            : Number(service.car_price);
    };


    const setStatus = (
        message = '',
        type = ''
    ) => {

        statusEl.textContent = message;
        statusEl.className = 'booking-status';

        if (message) {

            statusEl.classList.add('show');

            if (type) {
                statusEl.classList.add(type);
            }
        }
    };


    /* =========================
       SUPABASE DESCRIPTIONS
    ========================= */

    const loadDescriptions = async signal => {

        const response = await fetch(
            DESCRIPTIONS_API,
            {
                method: 'GET',
                signal,

                headers: {
                    'Accept': 'application/json'
                },

                cache: 'no-store'
            }
        );

        let data;

        try {

            data = await response.json();

        } catch {

            throw new Error(
                'Teenuste kirjeldusi ei õnnestunud laadida.'
            );
        }


        if (!response.ok) {

            throw new Error(
                data.error ||
                'Teenuste kirjeldusi ei õnnestunud laadida.'
            );
        }


        return new Map(

            (data.descriptions || []).map(item => [

                item.slug,

                item.description || ''

            ])
        );
    };


    /* =========================
       BOOKING API
    ========================= */

    const api = async (payload, signal) => {

        const response = await fetch(
            BOOKING_API,
            {
                method: 'POST',
                signal,

                headers: {
                    'Content-Type': 'application/json'
                },

                cache: 'no-store',

                body: JSON.stringify(payload)
            }
        );


        let data;

        try {

            data = await response.json();

        } catch {

            throw new Error(
                'Serverilt tuli vigane vastus.'
            );
        }


        if (!response.ok) {

            const error = new Error(
                data.error ||
                'Broneerimissüsteemi viga.'
            );

            error.status = response.status;

            throw error;
        }


        return data;
    };


    /* Shared catalogue. Prices, time and availability come from the same
       services response in the price list, comparison and booking form. */
    const catalogue = document.querySelector('#price-catalogue');
    const enquiries = document.querySelector('#booking-enquiries');
    const selection = document.querySelector('#booking-selection');
    const addonsHeading = document.querySelector('.booking-addons-head');
    const packageInfo = new Map([
        ['seebi-special', {
            duration: '3 päeva', finish: 'Üks etapp',
            coating: 'GYEON Q² Syncro EVO', protection: 'Kuni 50 kuud või 50 000 km'
        }],
        ['seebi-light', {
            duration: '1 päev', finish: 'Ei sisaldu',
            coating: 'GYEON Q² CanCoat EVO', protection: 'Kuni 12 kuud või 12 000 km'
        }]
    ]);
    const serviceDuration = service =>
        packageInfo.get(service.slug)?.duration || durationLabel(service.duration_minutes);
    const priceText = (service, vehicle = currentVehicleType()) =>
        money(servicePrice(service, vehicle));

    // Insert names and descriptions as text, including future catalogue entries.
    function element(tag, className, value) {
        const node = document.createElement(tag);
        if (className) node.className = className;
        if (value != null) node.textContent = value;
        return node;
    }

    function bookingLink(service, label, className) {
        const link = element('a', className, label);
        link.href = service.online_bookable ? '#booking' : '#contact';
        link.setAttribute('aria-label', label + ' – ' + service.name);
        if (service.online_bookable) link.dataset.bookService = service.slug;
        return link;
    }

    function priceCard(service) {
        const isPackage = packageInfo.has(service.slug);
        const card = element('article', 'price-card');
        card.classList.toggle('package-card', isPackage);
        card.classList.toggle('featured', service.slug === 'keemiline-puhastus');
        card.append(
            element('small', '', service.online_bookable ? serviceDuration(service) : 'Kokkuleppel'),
            element('h3', '', service.name),
            element('p', 'price-description', service.description)
        );

        function row(title, price) {
            const line = element('div', 'price-row');
            line.append(element('span', '', title), element('strong', '', price));
            card.append(line);
        }
        if (!service.online_bookable) {
            row('Hind ja kestus', 'Küsi pakkumist');
        } else if (service.fixed_price != null) {
            row('Kõik sõidukid', priceText(service));
        } else {
            row('Sõiduauto', priceText(service, 'soiduauto'));
            row('Maastur', priceText(service, 'maastur'));
        }
        const label = isPackage ? 'Broneeri pakett' : 'Broneeri aeg';
        card.append(bookingLink(service, service.online_bookable ? label : 'Võta ühendust', 'btn price-btn'));
        return card;
    }

    function packageComparison(packages) {
        const details = element('details', 'package-comparison');
        details.append(element('summary', '', 'Võrdle pakette'));
        const table = element('table');
        table.setAttribute('aria-label', 'Seebi pakettide võrdlus');
        const head = table.createTHead().insertRow();
        for (const title of ['Pakett', ...packages.map(s => s.name.replace(/^Seebi | pakett$/g, ''))]) {
            const cell = element('th', '', title);
            cell.scope = 'col';
            head.append(cell);
        }
        const body = table.createTBody();
        const rows = [
            ['Sise- ja välipuhastus', () => 'Sisaldub'],
            ['Poleerimine', service => packageInfo.get(service.slug).finish],
            ['Kerekaitse', service => packageInfo.get(service.slug).coating],
            ['Kerekaitse kestus', service => packageInfo.get(service.slug).protection],
            ['Klaaside kaitse', () => 'Sisaldub'],
            ['Töö kestus', serviceDuration],
            ['Sõiduauto', service => priceText(service, 'soiduauto')],
            ['Maastur', service => priceText(service, 'maastur')]
        ];
        for (const [label, value] of rows) {
            const row = body.insertRow();
            const heading = element('th', '', label);
            heading.scope = 'row';
            row.append(heading);
            for (const service of packages) row.insertCell().textContent = value(service);
        }
        details.append(table);
        return details;
    }

    function addonGroup(title, entries) {
        const group = element('div', 'price-card wide addon-list');
        group.append(element('h3', '', title));
        for (const service of entries) {
            const item = element('div', 'addon-row');
            const copy = element('div', 'addon-copy');
            copy.append(element('h4', '', service.name));
            if (service.description) copy.append(element('p', '', service.description));
            const cost = element('strong', 'addon-cost');
            if (service.fixed_price != null) {
                cost.textContent = priceText(service);
            } else {
                cost.textContent = 'Sõiduauto ' + priceText(service, 'soiduauto') +
                    ' · Maastur ' + priceText(service, 'maastur');
            }
            item.append(copy, element('span', 'addon-time', serviceDuration(service)), cost,
                bookingLink(service, 'Vali', 'btn dark addon-select'));
            group.append(item);
        }
        return group;
    }

    function renderCatalogue(primary, addons, offline) {
        const packages = primary.filter(s => packageInfo.has(s.slug));
        const singles = primary.filter(s => !packageInfo.has(s.slug)).concat(offline);
        const fragment = document.createDocumentFragment();
        const jump = element('nav', 'catalogue-jump');
        jump.setAttribute('aria-label', 'Hinnakirja jaotised');
        fragment.append(jump);
        function section(id, title) {
            const link = element('a', '', title);
            link.href = '#' + id;
            jump.append(link);
            const grid = element('div', 'price-grid');
            grid.id = id;
            grid.setAttribute('role', 'group');
            grid.setAttribute('aria-label', title);
            fragment.append(grid);
            return grid;
        }

        if (packages.length) {
            const group = section('packages', 'Paketid');
            group.append(...packages.map(priceCard));
            if (packages.length > 1) group.append(packageComparison(packages));
        }
        if (singles.length) section('services', 'Üksikteenused').append(...singles.map(priceCard));
        if (addons.length) {
            const group = section('addons', 'Lisateenused');
            const care = addons.filter(s => /^(esiklaasi-keraamika|nahahooldus|velgede-keraamika|plastikdetailide-kaitse)/.test(s.slug));
            const others = addons.filter(s => !care.includes(s));
            if (care.length) group.append(addonGroup('Kaitsetöötlused ja hooldus', care));
            if (others.length) group.append(addonGroup('Muud lisateenused', others));
        }
        catalogue.replaceChildren(fragment);
    }

    function serviceCard(service) {
        const card = element('label', 'booking-service');
        const input = element('input');
        input.type = 'checkbox';
        input.value = service.slug;
        input.addEventListener('change', handleSelectionChange);
        const body = element('span', 'booking-service-body');
        const top = element('span', 'booking-service-top');
        const check = element('span', 'booking-check', '✓');
        check.setAttribute('aria-hidden', 'true');
        top.append(element('span', 'booking-service-name', service.name), check);
        body.append(top);
        if (service.description) body.append(element('span', 'booking-service-description', service.description));
        const meta = element('span', 'booking-service-meta');
        const price = element('strong', 'booking-service-price', priceText(service));
        price.dataset.priceSlug = service.slug;
        meta.append(element('span', '', serviceDuration(service)), price);
        body.append(meta);
        card.append(input, body);
        return card;
    }

    function enquiryCard(service) {
        const item = element('div', 'ceramic-contact-card');
        const copy = element('div');
        copy.append(element('strong', '', service.name), element('span', '', service.description));
        item.append(copy, bookingLink(service, 'Küsi pakkumist', 'btn dark'));
        return item;
    }

    function renderServices() {
        const primary = services.filter(s => s.online_bookable && !s.is_addon);
        const addons = services.filter(s => s.online_bookable && s.is_addon);
        const offline = services.filter(s => !s.online_bookable);
        mainServicesEl.replaceChildren(...primary.map(serviceCard));
        addonServicesEl.replaceChildren(...addons.map(serviceCard));
        addonsHeading.hidden = !addons.length;
        enquiries.replaceChildren(...offline.map(enquiryCard));
        renderCatalogue(primary, addons, offline);
    }

    function updateDisplayedPrices() {
        bookingForm.querySelectorAll('[data-price-slug]').forEach(node => {
            const service = services.find(s => s.slug === node.dataset.priceSlug);
            if (service) node.textContent = priceText(service);
        });
    }

    catalogue.addEventListener('click', event => {
        const link = event.target.closest('[data-book-service]');
        if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
        const input = [...bookingForm.querySelectorAll('.booking-service input')]
            .find(item => item.value === link.dataset.bookService);
        if (input && !input.checked) {
            input.checked = true;
            input.dispatchEvent(new Event('change', { bubbles: true }));
        }
    });


    /* =========================
       SUMMARY
    ========================= */

    const transportChoice = document.querySelector('#transport-choice');
    const transportSame = document.querySelector('#transport-same');
    const pickupAddress = document.querySelector('#transport-pickup');
    const returnAddress = document.querySelector('#transport-return');
    const syncTransport = (total) => {
        if (!transportChoice) return;
        if (typeof total === 'number') {
            transportChoice.disabled = !(total >= 60);
            if (transportChoice.disabled) transportChoice.value = 'none';
        }
        const mode = transportChoice.value;
        document.querySelector('#transport-pickup-wrap').hidden = !['pickup','both'].includes(mode);
        document.querySelector('#transport-same-wrap').hidden = mode !== 'both';
        document.querySelector('#transport-return-wrap').hidden = !(mode === 'return' || (mode === 'both' && !transportSame.checked));
    };
    transportChoice?.addEventListener('change', () => syncTransport());
    transportSame?.addEventListener('change', () => syncTransport());

    const onlyPetHair = (slugs = selectedSlugs()) =>
        slugs.length === 1 && slugs[0] === 'lemmikloomakarvad';

    const updateSummary = () => {

        const selected =
            selectedServices();


        const totalPrice =
            selected.reduce(
                (sum, service) =>
                    sum +
                    servicePrice(service),
                0
            );


        const totalDuration =
            selected.reduce(
                (sum, service) =>
                    sum +
                    Number(
                        service.duration_minutes
                    ),
                0
            );


        const selectedDuration = selected.length === 1 ? serviceDuration(selected[0]) : durationLabel(totalDuration);

        if (discountQuote && !validDiscount()) {
            discountQuote = null;
            discountStatus.textContent = enteredDiscount() ? 'Valik muutus. Rakenda sooduskood uuesti.' : '';
        }
        const finalPrice = validDiscount() ? discountQuote.totalPrice : totalPrice;
        selection.hidden = selected.length === 0;
        selection.textContent = onlyPetHair()
            ? 'Lemmikloomakarvade eemaldamiseks vali lisaks veel üks üksikteenus.'
            : selected.length ? selected.map(s => s.name).join(' + ') + ' · ' + selectedDuration + ' · ' + money(finalPrice) : '';
        syncTransport(totalPrice);
        discountButton.disabled = discountPending || bookingPending || !selected.length || onlyPetHair() || !enteredDiscount();

        countEl.textContent =
            String(selected.length);


        durationEl.textContent =
            selected.length
                ? selectedDuration
                : '—';


        totalEl.textContent =
            selected.length
                ? money(finalPrice)
                : '—';


        if (
            selected.length &&
            dateEl.value &&
            selectedTime
        ) {

            submitSummaryEl.textContent =

                `${dateEl.value
                    .split('-')
                    .reverse()
                    .join('.')} ` +

                `kell ${selectedTime} • ` +

                `${money(finalPrice)} • ` +

                `${selectedDuration}`;

        }

        else if (selected.length) {

            submitSummaryEl.textContent =
                'Vali kuupäev ja vaba kellaaeg.';

        }

        else {

            submitSummaryEl.textContent =
                'Vali teenus ja aeg.';
        }


        submitEl.disabled = !(
            selected.length &&
            dateEl.value &&
            selectedTime &&
            !onlyPetHair() &&
            discountReady() &&
            !bookingPending
        );
    };


    /* =========================
       RESET TIME
    ========================= */

    discountInput.addEventListener('input', () => {
        discountQuote = null;
        discountStatus.textContent = enteredDiscount() ? 'Rakenda sooduskood hinna kontrollimiseks.' : '';
        updateSummary();
    });
    discountInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') { event.preventDefault(); if (!discountButton.disabled) discountButton.click(); }
    });
    discountButton.addEventListener('click', async () => {
        const code = enteredDiscount();
        const key = discountKey();
        if (!code || !selectedSlugs().length || onlyPetHair() || discountPending || bookingPending) return;
        discountQuote = null;
        discountPending = true;
        discountStatus.textContent = 'Kontrollin sooduskoodi…';
        updateSummary();
        try {
            const result = await api({action: 'discount', discountCode: code, vehicleType: currentVehicleType(), serviceSlugs: selectedSlugs()});
            if (code !== enteredDiscount() || key !== discountKey()) return;
            if (result.code !== code || !Number.isFinite(result.totalPrice) || !Number.isFinite(result.discountAmount)) throw new Error('Sooduskoodi kontroll ebaõnnestus.');
            discountQuote = {...result, key};
            discountStatus.textContent = 'Soodustus −' + money(result.discountAmount) + '. Lõpphind ' + money(result.totalPrice) + '.';
        } catch (error) {
            if (code === enteredDiscount() && key === discountKey()) discountStatus.textContent = error.message + ' Eemalda kood või proovi uuesti.';
        } finally {
            discountPending = false;
            if (code !== enteredDiscount() || key !== discountKey()) discountStatus.textContent = enteredDiscount() ? 'Rakenda sooduskood uuesti.' : '';
            updateSummary();
        }
    });
    const resetTime = () => {
        availabilityRequestId++;

        selectedTime = '';

        timeEl.value = '';


        timesEl.innerHTML = `
            <p class="booking-hint">
                ${onlyPetHair() ? 'Vali lisaks lemmikloomakarvade eemaldusele veel üks teenus.' : 'Vali teenus ja kuupäev, et näha vabu aegu.'}
            </p>
        `;


        updateSummary();
    };


    /* =========================
       SERVICE SELECTION
    ========================= */

    function handleSelectionChange(event) {
        const changed = event.target;
        if (changed.checked) {
            for (const input of bookingForm.querySelectorAll('.booking-service input:checked')) {
                if (input !== changed && (packageInfo.has(changed.value) || packageInfo.has(input.value))) {
                    input.checked = false;
                }
            }
        }
        setStatus();
        resetTime();
        if (dateEl.value && selectedSlugs().length) loadAvailability();
    }

    /* =========================
       AVAILABILITY
    ========================= */

    const loadAvailability =
        async () => {


        const slugs =
            selectedSlugs();


        if (
            !slugs.length || onlyPetHair(slugs) ||
            !dateEl.value
        ) {

            resetTime();

            return;
        }


        const requestId =
            ++availabilityRequestId;


        selectedTime = '';

        timeEl.value = '';


        timesEl.innerHTML = `
            <p class="booking-hint">
                Vabade aegade laadimine…
            </p>
        `;


        submitEl.disabled = true;


        try {

            const result =
                await api({

                    action:
                        'availability',

                    date:
                        dateEl.value,

                    vehicleType:
                        currentVehicleType(),

                    serviceSlugs:
                        slugs
                });


            if (
                requestId !==
                availabilityRequestId
            ) {

                return;
            }


            syncTransport(Number(result.totalPrice));
            durationEl.textContent =
                result.durationLabel;


            totalEl.textContent =
                money(
                    result.totalPrice
                );


            if (!result.slots.length) {

                timesEl.innerHTML = `
                    <p class="booking-hint">
                        Sellel päeval ei ole valitud töö jaoks
                        sobivat vaba aega.
                        Vali teine kuupäev.
                    </p>
                `;


                updateSummary();

                return;
            }


            timesEl.innerHTML =

                result.slots

                    .map(time => `

                        <button
                            type="button"
                            class="booking-time-btn"
                            data-time="${time}"
                        >
                            ${time}
                        </button>

                    `)

                    .join('');


            timesEl
                .querySelectorAll(
                    '.booking-time-btn'
                )
                .forEach(button => {


                    button.addEventListener(
                        'click',
                        () => {


                            timesEl
                                .querySelectorAll(
                                    '.booking-time-btn'
                                )
                                .forEach(btn =>

                                    btn.classList.remove(
                                        'active'
                                    )
                                );


                            button.classList.add(
                                'active'
                            );


                            selectedTime =
                                button.dataset.time;


                            timeEl.value =
                                selectedTime;


                            setStatus();

                            updateSummary();
                        }
                    );
                });


            updateSummary();

        }

        catch (error) {


            if (
                requestId !==
                availabilityRequestId
            ) {

                return;
            }


            timesEl.replaceChildren(element('p', 'booking-hint', error.message));


            updateSummary();
        }
    };


    /* =========================
       DATE
    ========================= */

    const tallinnToday = () => {

        const parts =
            new Intl.DateTimeFormat(
                'en-CA',
                {
                    timeZone:
                        'Europe/Tallinn',

                    year:
                        'numeric',

                    month:
                        '2-digit',

                    day:
                        '2-digit'
                }
            )
            .formatToParts(
                new Date()
            );


        const map =
            Object.fromEntries(

                parts

                    .filter(
                        part =>
                            part.type !==
                            'literal'
                    )

                    .map(
                        part => [
                            part.type,
                            part.value
                        ]
                    )
            );


        return (
            `${map.year}-` +
            `${map.month}-` +
            `${map.day}`
        );
    };


    const addDays = (
        dateString,
        days
    ) => {

        const [
            year,
            month,
            day
        ] = dateString
            .split('-')
            .map(Number);


        const date =
            new Date(
                Date.UTC(
                    year,
                    month - 1,
                    day + days
                )
            );


        return [

            date.getUTCFullYear(),

            String(
                date.getUTCMonth() + 1
            ).padStart(2, '0'),

            String(
                date.getUTCDate()
            ).padStart(2, '0')

        ].join('-');
    };


    const configureDateLimits = () => {

        const today =
            tallinnToday();


        dateEl.min =
            today;


        dateEl.max =
            addDays(
                today,
                60
            );
    };


    /* =========================
       VEHICLE TYPE
    ========================= */

    bookingForm
        .querySelectorAll(
            'input[name="vehicle-type"]'
        )
        .forEach(input => {


            input.addEventListener(
                'change',
                async () => {


                    updateDisplayedPrices();

                    resetTime();

                    updateSummary();


                    if (
                        dateEl.value &&
                        selectedSlugs().length
                    ) {

                        await loadAvailability();
                    }
                }
            );
        });


    /* =========================
       DATE CHANGE
    ========================= */

    dateEl.addEventListener(
        'change',
        () => {


            selectedTime = '';

            timeEl.value = '';


            setStatus();

            loadAvailability();
        }
    );


    /* =========================
       CREATE BOOKING
    ========================= */

    bookingForm.addEventListener(
        'submit',
        async event => {


            event.preventDefault();
            if (bookingPending) return;
            if (!discountReady()) {
                setStatus('Rakenda sooduskood või eemalda see.', 'error');
                return;
            }

            if (onlyPetHair()) {
                setStatus('Vali lisaks lemmikloomakarvade eemaldusele veel üks teenus.', 'error');
                return;
            }
            if (!selectedSlugs().length) {

                setStatus(
                    'Vali vähemalt üks teenus.',
                    'error'
                );

                return;
            }


            if (
                !dateEl.value ||
                !selectedTime
            ) {

                setStatus(
                    'Vali kuupäev ja vaba kellaaeg.',
                    'error'
                );

                return;
            }


            const name =
                document
                    .querySelector(
                        '#booking-name'
                    )
                    .value
                    .trim();


            const phone =
                document
                    .querySelector(
                        '#booking-phone'
                    )
                    .value
                    .trim();


            const email =
                document
                    .querySelector(
                        '#booking-email'
                    )
                    .value
                    .trim();


            if (
                name.length < 2 ||
                phone.length < 5
            ) {

                setStatus(
                    'Sisesta palun nimi ja telefoninumber.',
                    'error'
                );

                return;
            }


            if (
                !email ||
                !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(
                    email
                )
            ) {

                setStatus(
                    'Sisesta korrektne e-posti aadress.',
                    'error'
                );

                return;
            }


            const mode = transportChoice?.value || 'none';
            const pickup = pickupAddress?.value.trim() || '';
            const dropoff = mode === 'both' && transportSame.checked ? pickup : (returnAddress?.value.trim() || '');
            const needsPickup = ['pickup','both'].includes(mode);
            const needsReturn = ['return','both'].includes(mode);
            if (mode !== 'none' && (transportChoice.disabled || (needsPickup && !pickup) || (needsReturn && !dropoff))) {
                setStatus('Sisesta vajalikud transpordiaadressid Tallinnas. Tasuta transport kehtib alates 60 € tellimusest.', 'error');
                return;
            }
            const transportNotes = mode === 'none' ? '' : [
                'Tasuta transport Tallinnas (ajad eraldi kokkuleppel)',
                needsPickup ? 'Pealevõtt: ' + pickup : '',
                needsReturn ? 'Tagastamine: ' + dropoff : ''
            ].filter(Boolean).join('\n');
            const customerNotes = document.querySelector('#booking-notes').value.trim();
            const combinedNotes = [transportNotes, customerNotes].filter(Boolean).join('\n\n');
            if (combinedNotes.length > 1000) {
                setStatus('Palun lühenda lisainfot, et transpordiaadressid mahuksid broneeringusse.', 'error');
                return;
            }

            bookingPending = true;
            discountInput.disabled = true;
            discountButton.disabled = true;
            submitEl.disabled =
                true;


            submitEl.textContent =
                'Kinnitan…';


            setStatus(
                'Broneeringu kinnitamine…',
                'loading'
            );


            try {


                const result =
                    await api({


                        action:
                            'create',


                        date:
                            dateEl.value,


                        time:
                            selectedTime,


                        vehicleType:
                            currentVehicleType(),


                        serviceSlugs:
                            selectedSlugs(),


                        discountCode: validDiscount() ? discountQuote.code : null,
                        discountAmount: validDiscount() ? discountQuote.discountAmount : 0,

                        website:
                            document
                                .querySelector(
                                    '#booking-website'
                                )
                                .value,


                        customer: {


                            name,


                            phone,


                            email,


                            vehicleMakeModel:
                                document
                                    .querySelector(
                                        '#booking-vehicle'
                                    )
                                    .value
                                    .trim(),


                            registrationNumber:
                                document
                                    .querySelector(
                                        '#booking-registration'
                                    )
                                    .value
                                    .trim(),


                            notes: combinedNotes
                        }
                    });


                setStatus(

                    `Broneering kinnitatud! ` +

                    `${dateEl.value
                        .split('-')
                        .reverse()
                        .join('.')} ` +

                    `kell ${selectedTime}. ` +

                    `Kokku ${money(
                        result.totalPrice
                    )}, ` +

                    `eeldatav kestus ` +

                    `${result.durationLabel}.`,

                    'success'
                );


                bookingForm
                    .querySelectorAll(
                        '.booking-service input'
                    )
                    .forEach(input => {

                        input.checked =
                            false;
                    });


                document.querySelector(
                    '#booking-name'
                ).value = '';


                document.querySelector(
                    '#booking-phone'
                ).value = '';


                document.querySelector(
                    '#booking-email'
                ).value = '';


                document.querySelector(
                    '#booking-vehicle'
                ).value = '';


                document.querySelector(
                    '#booking-registration'
                ).value = '';


                document.querySelector(
                    '#booking-notes'
                ).value = '';


                if (transportChoice) {
                    transportChoice.value = 'none';
                    transportSame.checked = true;
                    pickupAddress.value = '';
                    returnAddress.value = '';
                }
                discountInput.value = '';
                discountQuote = null;
                discountStatus.textContent = '';
                dateEl.value = '';

                selectedTime = '';

                timeEl.value = '';


                timesEl.innerHTML = `
                    <p class="booking-hint">
                        Vali esmalt vähemalt üks
                        teenus ja kuupäev.
                    </p>
                `;


                updateSummary();

            }

            catch (error) {


                setStatus(
                    error.message,
                    'error'
                );


                if (
                    error.status === 409
                ) {

                    if (enteredDiscount()) { discountQuote = null; discountStatus.textContent = 'Kontrolli sooduskoodi uuesti.'; }
                    await loadAvailability();
                }

            }

            finally {


                bookingPending = false;
                discountInput.disabled = false;
                submitEl.textContent =
                    'Kinnita broneering';


                updateSummary();
            }
        }
    );


    /* =========================
       INITIAL LOAD
    ========================= */

    // Only the read-only catalogue may retry. A booking is never resubmitted.
    async function loadCatalogue() {
        const request = () => api({ action: 'services' }, window.AbortSignal?.timeout?.(15000));
        try {
            return await request();
        } catch (error) {
            if (error.status && error.status < 500) throw error;
            await new Promise(resolve => setTimeout(resolve, 600));
            return request();
        }
    }

    /* A missing description must not block prices, time selection or booking. */
    async function initBooking() {
        configureDateLimits();
        catalogue.setAttribute('aria-busy', 'true');
        setStatus();
        for (const area of [catalogue, mainServicesEl]) {
            area.replaceChildren(element('p', 'booking-loading', 'Laadime teenuseid ja hindu…'));
        }
        try {
            const [result, descriptions] = await Promise.all([
                loadCatalogue(),
                loadDescriptions(window.AbortSignal?.timeout?.(6000)).catch(() => new Map())
            ]);
            if (!Array.isArray(result.services) || !result.services.length) throw new Error();
            services = result.services.map(s => ({
                ...s,
                description: descriptions.get(s.slug) || s.description || ''
            }));
            renderServices();
            updateSummary();
            // The catalogue changes the height above direct links opened on first load.
            const target = document.getElementById(location.hash.slice(1));
            if (target && initialAnchor === location.hash && !userMoved) {
                target.scrollIntoView({ behavior: 'instant' });
            }
        } catch {
            for (const area of [catalogue, mainServicesEl]) {
                const message = element('div', 'booking-loading');
                const phone = element('a', '', '+372 558 4424');
                phone.href = 'tel:+3725584424';
                const retry = element('button', 'btn dark retry-prices', 'Proovi uuesti');
                retry.type = 'button';
                retry.addEventListener('click', initBooking);
                message.append('Teenuste laadimine ebaõnnestus. Broneerimiseks helista ', phone, '.', retry);
                area.replaceChildren(message);
            }
        } finally {
            catalogue.setAttribute('aria-busy', 'false');
        }
    }

    const initialAnchor = location.hash;
    let userMoved = false;
    for (const event of ['pointerdown', 'wheel', 'keydown', 'touchstart']) {
        window.addEventListener(event, () => { userMoved = true; }, { once: true, passive: true });
    }
    initBooking();
}
