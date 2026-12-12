const menuToggle = document.querySelector('.menu-toggle');
const navLinks = document.querySelector('.nav-links');

if (menuToggle && navLinks) {
    menuToggle.addEventListener('click', () => {
        const isOpen = navLinks.classList.toggle('active');
        menuToggle.classList.toggle('active');
        document.body.classList.toggle('menu-open', isOpen);
        menuToggle.setAttribute('aria-expanded', isOpen ? 'true' : 'false');
    });

    document.querySelectorAll('.nav-links a').forEach(link => {
        link.addEventListener('click', () => {
            navLinks.classList.remove('active');
            menuToggle.classList.remove('active');
            document.body.classList.remove('menu-open');
            menuToggle.setAttribute('aria-expanded', 'false');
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
    threshold: 0.12
});

revealItems.forEach(item => {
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


    const packageDurations = new Map([['seebi-light', '1 päev'], ['seebi-special', '3 päeva']]);
    let requestedPackage;
    let services = [];
    let selectedTime = '';
    let availabilityRequestId = 0;
    let discountQuote = null;
    let discountPending = false;
    let bookingPending = false;
    const discountBox = document.createElement('div');
    discountBox.style.margin = '16px 0';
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


    const servicePrice = service => {

        if (
            service.fixed_price !== null &&
            service.fixed_price !== undefined
        ) {
            return Number(service.fixed_price);
        }

        return currentVehicleType() === 'maastur'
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

    const loadDescriptions = async () => {

        const response = await fetch(
            DESCRIPTIONS_API,
            {
                method: 'GET',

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

    const api = async payload => {

        const response = await fetch(
            BOOKING_API,
            {
                method: 'POST',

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


    /* =========================
       PRICES
    ========================= */

    const priceText = service => {

        if (
            service.fixed_price !== null &&
            service.fixed_price !== undefined
        ) {

            return money(
                service.fixed_price
            );
        }


        const price =
            currentVehicleType() === 'maastur'
                ? service.suv_price
                : service.car_price;


        return money(price);
    };


    /* =========================
       SERVICE CARDS
    ========================= */

    const serviceCard = service => `

        <label class="booking-service">

            <input
                type="checkbox"
                value="${service.slug}"
            >

            <span class="booking-service-body">

                <span class="booking-service-top">

                    <span class="booking-service-name">
                        ${service.name}
                    </span>

                    <span class="booking-check">
                        ✓
                    </span>

                </span>


                ${
                    service.description
                        ? `
                            <span class="booking-service-description">
                                ${service.description}
                            </span>
                        `
                        : ''
                }


                <span class="booking-service-meta">

                    <span>
                        ${packageDurations.get(service.slug) || durationLabel(
                            service.duration_minutes
                        )}
                    </span>

                    <strong
                        class="booking-service-price"
                        data-price-slug="${service.slug}"
                    >
                        ${priceText(service)}
                    </strong>

                </span>

            </span>

        </label>
    `;


    const renderServices = () => {

        const bookable =
            services.filter(
                service =>
                    service.online_bookable
            );


        const primary =
            bookable.filter(
                service =>
                    !service.is_addon
            );


        const addons =
            bookable.filter(
                service =>
                    service.is_addon
            );


        mainServicesEl.innerHTML =
            primary
                .map(serviceCard)
                .join('');


        addonServicesEl.innerHTML =
            addons
                .map(serviceCard)
                .join('');


        bookingForm
            .querySelectorAll(
                '.booking-service input'
            )
            .forEach(input => {

                input.addEventListener(
                    'change',
                    handleSelectionChange
                );
            });
    };


    /* =========================
       UPDATE PRICES
    ========================= */

    const updateDisplayedPrices = () => {

        services.forEach(service => {

            const price =
                bookingForm.querySelector(
                    `[data-price-slug="${service.slug}"]`
                );


            if (price) {

                price.textContent =
                    priceText(service);
            }
        });
    };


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


        const selectedDuration = packageDurations.get(selected[0]?.slug) || durationLabel(totalDuration);

        if (discountQuote && !validDiscount()) {
            discountQuote = null;
            discountStatus.textContent = enteredDiscount() ? 'Valik muutus. Rakenda sooduskood uuesti.' : '';
        }
        const finalPrice = validDiscount() ? discountQuote.totalPrice : totalPrice;
        syncTransport(totalPrice);
        discountButton.disabled = discountPending || bookingPending || !selected.length || !enteredDiscount();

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
        if (!code || !selectedSlugs().length || discountPending || bookingPending) return;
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
                Vali kuupäev, et näha vabu aegu.
            </p>
        `;


        updateSummary();
    };


    /* =========================
       SERVICE SELECTION
    ========================= */

    const handleSelectionChange =
        async event => {


        const changed = event?.target;
        if (changed?.checked && changed.matches('.booking-service input')) {
            for (const input of bookingForm.querySelectorAll('.booking-service input:checked')) {
                if (input !== changed && (packageDurations.has(changed.value) || packageDurations.has(input.value))) {
                    input.checked = false;
                }
            }
        }

        if (
            event?.target?.value ===
                'lemmikloomakarvad' &&
            event.target.checked
        ) {

            const otherSelected =
                selectedSlugs().some(
                    slug =>
                        slug !==
                        'lemmikloomakarvad'
                );


            if (!otherSelected) {

                event.target.checked = false;


                setStatus(

                    'Lemmikloomakarvade eemaldus on ainult ' +
                    'lisateenus. Vali kõigepealt mõni muu teenus.',

                    'error'
                );

            }

            else {

                setStatus();
            }

        }

        else {

            setStatus();
        }


        resetTime();

        updateSummary();


        if (
            dateEl.value &&
            selectedSlugs().length
        ) {

            await loadAvailability();
        }
    };


    /* =========================
       AVAILABILITY
    ========================= */

    const loadAvailability =
        async () => {


        const slugs =
            selectedSlugs();


        if (
            !slugs.length ||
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


            timesEl.innerHTML = `
                <p class="booking-hint">
                    ${error.message}
                </p>
            `;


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

    const initBooking =
        async () => {


        configureDateLimits();


        try {


            const [
                result,
                descriptions
            ] =
                await Promise.all([

                    api({
                        action:
                            'services'
                    }),

                    loadDescriptions()
                ]);


            services =
                (result.services || [])
                    .map(service => ({

                        ...service,

                        description:
                            descriptions.get(
                                service.slug
                            ) || ''

                    }));


            renderServices();

            updateDisplayedPrices();

            updateSummary();

        }

        catch (error) {


            mainServicesEl.innerHTML = `
                <div class="booking-loading">
                    ${error.message}
                </div>
            `;


            addonServicesEl.innerHTML =
                '';


            setStatus(
                'Broneerimissüsteemi teenuseid ei õnnestunud laadida. Proovi lehte värskendada.',
                'error'
            );
        }
    };


    const selectPackage = slug => {
        const input = bookingForm.querySelector(`.booking-service input[value="${slug}"]`);
        if (input) {
            input.checked = true;
            input.dispatchEvent(new Event('change'));
        }
    };
    document.querySelectorAll('[data-book-package]').forEach(link => {
        link.addEventListener('click', () => {
            requestedPackage = link.dataset.bookPackage;
            selectPackage(requestedPackage);
        });
    });
    initBooking().then(() => {
        if (requestedPackage) selectPackage(requestedPackage);
    });
}
