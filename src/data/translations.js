import { siteConfig } from './siteConfig';

const { delivery } = siteConfig;
// 0756 157 067: telefonul în forma obișnuită în România, pentru textele în română
const shopPhoneLocal = siteConfig.contact.phone.replace(/^\+40\s?/, '0');

export const translations = {
  ro: {
    // Header
    home: 'Acasă',
    shopNav: 'Meniu',
    configuratorNav: 'Configurator',
    weddingNav: 'Ofertă evenimente',
    cakes: 'Torturi',
    pastries: 'Prăjituri',
    cookies: 'Cookies',
    aboutNav: 'Despre Noi',
    contactNav: 'Contact',
    
    // Hero
    heroTitle: 'Patiserie Artizanală, Făcută Proaspătă Zilnic',
    heroSubtitle: 'Descoperiți eleganța în fiecare bucată. Torturi premium și prăjituri made with love.',
    shopNow: 'Comandă Acum',
    
    // Best Sellers
    bestSellers: 'Cele Mai Vândute',
    bestSellersSubtitle: 'Produsele noastre cele mai iubite',
    viewDetails: 'Vezi Detalii',

    // ===== LANDING PAGE (home) =====
    landing: {
      heroTagline: 'Locul unde eleganța franceză întâlnește exigența germană.',
      orderNow: 'Comandă Acum',
      heroImageAlt: 'Două felii de prăjitură cu blat în straturi și glazură de ciocolată, decorate cu cireșe, pe o farfurie de porțelan',
      aboutTitle: 'Deserturi artizanale create cu drag pentru frumos',
      aboutP1: 'Prăjiturile noastre îmbină cunoștințe de chimie, tehnici clasice de cofetărie și materie primă de cea mai bună calitate pentru a realiza deserturi memorabile pentru tine și invitații tăi.',
      aboutP2: 'Ne place să realizăm deserturi personalizate inspirate din cofetăria franțuzească și cea românească.',
      mostAppreciated: 'Cele mai apreciate produse',
      faqTitle: 'Întrebări frecvente',
      faq: [
        {
          title: 'Torturi personalizate',
          text: 'Da, realizăm torturi cu decor și formă personalizată. Ne place să ne punem creativitatea la încercare.'
        },
        {
          title: 'Transport',
          text: `Oferim transport pentru produsele noastre. Tariful în Cluj-Napoca este de ${delivery.feeCluj} lei, iar în afara orașului este ${delivery.feeOutside} lei. Comenzile de peste ${delivery.freeThreshold} de lei beneficiază de transport gratuit.`
        },
        {
          title: 'Ingrediente',
          text: 'Utilizăm doar materie primă de cea mai bună calitate și toate produsele sunt realizate artizanal în laboratorul nostru.'
        },
        {
          title: 'Candybar',
          text: 'Realizăm toate produsele dulci pentru evenimentul tău ca tu să te poți bucura de momentele cu cei dragi.'
        },
        {
          title: 'Artizanal',
          text: 'Produsele noastre sunt realizate în șarje mici pe comandă pentru a putea asigura aceeași prospețime și calitate de fiecare dată.'
        }
      ]
    },
    
    // Categories
    categories: 'Categorii',
    categoriesSubtitle: 'Explorează colecția noastră',
    
    // Trust badges
    freshDaily: 'Proaspăt Zilnic',
    localIngredients: 'Ingrediente Locale',
    customOrders: 'Comenzi Personalizate',
    expressDelivery: 'Livrare Express',
    
    // Product
    selectSize: 'Selectează Mărimea',
    selectFlavor: 'Selectează Aroma',
    quantity: 'Cantitate',
    ingredients: 'Ingrediente',
    allergens: 'Alergeni',
    goesWellWith: 'Se Potrivește Bine Cu',

    // Nutritional Info
    nutritionalInfo: 'Informații Nutriționale',
    per100g: 'per 100g',
    calories: 'Calorii',
    fat: 'Grăsimi',
    saturatedFat: 'Grăsimi saturate',
    carbs: 'Carbohidrați',
    sugars: 'Zaharuri',
    protein: 'Proteine',
    salt: 'Sare',

    // Footer
    quickLinks: 'Link-uri Rapide',
    followUs: 'Urmărește-ne',
    allRightsReserved: 'Toate drepturile rezervate',
    legalInfo: 'Informații Legale',
    termsAndConditions: 'Termeni și Condiții',
    privacyPolicy: 'Politica de Confidențialitate',
    cookiePolicy: 'Politica de Cookies',
    anpc: 'ANPC',
    euDispute: 'Soluționare Litigii UE',
    newsletter: 'Newsletter',
    newsletterDescription: 'Abonează-te pentru oferte exclusive și noutăți',
    newsletterNamePlaceholder: 'Numele tău',
    newsletterEmailPlaceholder: 'Adresa ta de email',
    newsletterSubscribe: 'Abonează-te',
    newsletterAgree: 'Accept',
    newsletterPrivacy: 'politica de confidențialitate',
    stayUpdated: 'Rămâi la Curent',
    newsletterModalTitle: 'Abonează-te la Newsletter',
    newsletterModalDescription: 'Primește în avans informații despre noile colecții, oferte exclusive și evenimente speciale.',
    newsletterButtonDescription: 'Fii la curent cu noutățile și ofertele noastre exclusive.',
    
    // Common
    lei: 'lei',
    piece: 'bucată',
    close: 'Închide',

    // ===== CONTACT PAGE =====
    contact: {
      title: 'Contactează-ne',
      subtitle: 'Suntem aici să te ajutăm',
      formTitle: 'Trimite-ne un mesaj',
      infoTitle: 'Informații Contact',
      labels: {
        name: 'Nume Complet',
        email: 'Email',
        phone: 'Telefon',
        subject: 'Subiect',
        message: 'Mesaj',
        address: 'Adresă',
        hours: 'Program',
        orderDate: 'Pentru ce dată este comanda?',
        optional: 'opțional'
      },
      placeholders: {
        contact: 'Ce produse dorești, cantitatea, ridicare sau livrare…',
        custom_cake: 'Aroma, decorul, mesajul de pe tort, alergii de care să ținem cont…',
        event: 'Tipul evenimentului, locul și ce ai vrea să pregătim…'
      },
      errors: {
        tooMany: 'Am primit deja mai multe mesaje de la acest număr de telefon. Vă rugăm să încercați mai târziu sau să ne sunați.',
        invalid: 'Vă rugăm verificați datele introduse (de exemplu, data nu poate fi în trecut).'
      },
      send: 'Trimite Mesaj',
      success: 'Mulțumim! Mesajul tău a fost trimis cu succes. Te vom contacta în curând.',
      socialTitle: 'Urmărește-ne',
      socialDescription: 'Rămâi la curent cu cele mai noi creații'
    },
    location: {
      title: 'Unde ne găsești',
      directions: 'Rute',
      viewOnMaps: 'Vezi pe Google Maps',
      followInstagram: 'Urmărește-ne pe Instagram',
      special: 'Program special'
    },
    footer: {
      legalNav: 'Informații legale',
      terms: 'Termeni',
      privacy: 'Confidențialitate',
      cookies: 'Cookies',
      foodWaste: 'Risipa alimentară',
      salBadge: 'ANPC – Soluționarea alternativă a litigiilor (SAL)',
      solBadge: 'Soluționarea online a litigiilor (UE)',
      tradeRegister: 'Reg. Com.'
    },

    // ===== ABOUT PAGE =====
    about: {
      title: 'Despre Odette',
      subtitle: 'Patiserie Artizanală din Inimă',
      story: {
        title: 'Povestea Noastră',
        text: 'Odette a luat naștere din pasiunea pentru patiserie fină și dorința de a aduce bucurie prin fiecare creație. Începută ca un vis modest, astăzi suntem mândri să oferim cele mai delicioase torturi și prăjituri din orașul nostru. Fiecare produs este realizat cu ingrediente premium și multă dragoste, respectând rețete tradiționale dar și inovând constant.'
      },
      mission: {
        title: 'Misiunea Noastră',
        text: 'Să creăm momente dulci și memorabile pentru fiecare client, oferind produse de cea mai înaltă calitate, realizate cu pasiune și dedicare.'
      },
      values: {
        title: 'Valorile Noastre',
        passion: {
          title: 'Pasiune',
          description: 'Fiecare produs este făcut cu dragoste și atenție la detalii'
        },
        quality: {
          title: 'Calitate Premium',
          description: 'Folosim doar cele mai bune ingrediente, multe dintre ele importate'
        },
        customer: {
          title: 'Orientare către Client',
          description: 'Satisfacția clientului este prioritatea noastră numărul unu'
        },
        freshness: {
          title: 'Prospeţime',
          description: 'Produsele noastre sunt preparate zilnic, proaspete și delicioase'
        }
      },
      team: {
        title: 'Echipa Noastră',
        description: 'Suntem o echipă de patiseri pasionați, fiecare cu propria specialitate și dragostea pentru arta culinară.'
      },
      cta: 'Descoperă Produsele Noastre'
    },

    // ===== SHOP PAGE =====
    shop: {
      title: 'Produse',
      subtitle: 'Descoperă produsele noastre delicioase',
      loading: 'Se încarcă produsele...',
      error: 'Eroare la încărcarea produselor',
      tryAgain: 'Încercați din nou',
      all: 'Toate',
      noProducts: 'Nu am găsit produse în această categorie',
      productsCount: 'produse delicioase',
      galleryTitle: 'Modele decor',
      flavorsTitle: 'Arome',
      decorNote: 'Pozele de la secțiunea "Arome" sunt decorurile standard pentru fiecare tort, realizăm decoruri personalizate la cerere.',
      orderTitle: 'Cum comand un tort?',
      orderCta: 'Contactează-ne',
      configuratorText: 'Sau configurează-ți tortul în 3D, vezi prețul pe loc și comandă online.',
      configuratorCta: 'Deschide configuratorul',
      orderSteps: [
        {
          step: 'Pasul 1',
          title: 'Alegi aroma',
          text: 'Putem realiza oricare din aromele de mai jos în formă de tort. Tu trebuie doar să decizi care din ele îți place cel mai mult și care le-ar plăcea invitaților tăi.'
        },
        {
          step: 'Pasul 2',
          title: 'Alegi dimensiunea',
          text: 'Dimensiunea trebuie aleasă în funcție de numărul de invitați. O felie de tort are aproximativ 100-120g și înmulțești cu numărul de invitați ca să afli greutatea necesară.'
        },
        {
          step: 'Pasul 3',
          title: 'Alegi decorul',
          text: 'Ne place foarte mult să încercăm decoruri noi și ne plac provocările. Așa că alege-ți orice decor de pe Pinterest sau de pe internet și hai să discutăm cum putem realiza tortul visurilor tale.'
        },
        {
          step: 'Pasul 4',
          title: 'Ne contactezi',
          text: 'Scrie-ne și stabilim împreună toate detaliile comenzii tale.',
          link: '/contact'
        }
      ]
    },

    // ===== COMMON UI =====
    common: {
      loading: 'Se încarcă...',
      error: 'A apărut o eroare',
      tryAgain: 'Încercați din nou',
      save: 'Salvează',
      cancel: 'Anulează',
      confirm: 'Confirmă',
      anyTime: 'Oricând',
      minimumNextDay: '(minim următoarea zi)'
    },

    // ===== COOKIE CONSENT =====
    cookieConsent: {
      // Banner
      bannerTitle: 'Utilizăm cookies',
      bannerDescription: 'Utilizăm cookie-uri pentru a vă îmbunătăți experiența pe site-ul nostru. Cookie-urile esențiale sunt necesare pentru funcționarea site-ului, în timp ce cookie-urile opționale ne ajută să analizăm traficul și să personalizăm conținutul.',
      learnMore: 'Află mai multe despre politica noastră de cookies',
      acceptAll: 'Acceptă toate',
      rejectAll: 'Respinge opționale',
      managePreferences: 'Personalizează',

      // Preferences Modal
      preferencesTitle: 'Preferințe Cookie-uri',
      preferencesDescription: 'Alegeți ce tipuri de cookie-uri acceptați. Cookie-urile esențiale sunt necesare pentru funcționarea site-ului.',
      savePreferences: 'Salvează preferințele',
      alwaysActive: 'Mereu activ',

      // Categories
      essentialTitle: 'Cookie-uri Esențiale',
      essentialDescription: 'Necesare pentru funcționarea de bază a site-ului. Include autentificare, coș de cumpărături și securitate. Nu pot fi dezactivate.',
      analyticsTitle: 'Cookie-uri de Analiză',
      analyticsDescription: 'Ne ajută să înțelegem cum este utilizat site-ul nostru prin colectarea de informații anonime despre vizite și comportament.',
      marketingTitle: 'Cookie-uri de Marketing',
      marketingDescription: 'Folosite pentru a afișa reclame relevante pe alte site-uri și platforme de social media.',

      // Footer link
      manageCookies: 'Gestionează cookie-urile'
    },
    // ===== CONFIGURATOR DE TORT (/configurator-tort, src/configurator/) =====
    // Numele opțiunilor (forme, culori, decoruri) stau în supabase/functions/_shared/cake.ts:
    // le folosesc și funcțiile de plată, pentru bon și e-mailuri.
    configurator: {
      page: {
        loading: 'Se încarcă previzualizarea 3D…',
        title: 'Configurator tort personalizat',
        subtitle: 'Personalizează fiecare detaliu și explorează interiorul tortului tău în 3D',
        estimate: 'Preț estimat',
      },
      canvas: {
        hint: 'Trage pentru a roti · Derulează pentru zoom',
        flavors: 'Aromă rapidă',
        view3d: 'Vedere 3D',
        viewTop: 'Vedere de sus',
        resetView: 'Resetare vedere',
        rotate: 'Rotire',
        rotateStop: 'Oprește rotirea tortului',
        rotateStart: 'Pornește rotirea tortului',
        cutaway: 'Secțiune interior',
        cutawayOn: 'Secțiune activă — apasă pentru tort întreg',
        cutawayOff: 'Tort întreg — apasă pentru secțiune',
        replay: 'Redă din nou animația feliei',
      },
      panel: {
        steps: ['Formă', 'Niveluri', 'Aromă', 'Decor', 'Extra'],
        stepsNav: 'Pașii configuratorului',
        step: 'Pasul',
        included: 'inclus',
        from: 'de la',
        shapeSize: 'Formă și Dimensiune',
        shape: 'Formă',
        size: 'Dimensiune',
        tiersTitle: 'Număr de Niveluri',
        tiersGroup: 'Număr de niveluri',
        unavailable: 'indisponibil pentru această formă',
        flavorTitle: 'Aroma: tortul tău preferat',
        flavor: 'Aromă',
        decorTitle: 'Stil Îmbrăcare și Culoare Exterior',
        style: 'Tip decor exterior',
        color: 'Culoare cremă exterior',
        extraTitle: 'Decorațiuni și Toppinguri Extra',
        extraGroup: 'Decorațiuni extra',
        photoTitle: 'Poza pentru tort',
        photoChoose: 'Alege poza',
        photoChange: 'Schimbă poza',
        photoWorking: 'Pregătim poza…',
        photoHint: 'JPEG, PNG sau WebP. O vezi imediat pe tort; ne-o trimiți abia odată cu comanda.',
        photoTooLarge: 'Poza e prea mare (cel mult 25 MB). Încearcă alta.',
        photoUnreadable: 'Nu am putut citi poza. Încearcă un JPEG, PNG sau WebP.',
        photoTiered: 'La torturile etajate, trimite-ne poza pe WhatsApp, împreună cu cererea de ofertă.',
        photoPreview: 'Poza aleasă',
        selected: 'Selectat',
        summary: 'Vezi rezumatul tortului',
        summaryShort: 'Vezi rezumatul',
        estimate: 'Preț estimat',
        earliest: 'Disponibil cel mai devreme:',
        reset: 'Resetează configurația',
      },
      rows: {
        shape: 'Formă',
        size: 'Dimensiune',
        tiers: 'Niveluri',
        flavor: 'Aromă',
        allergens: 'Alergeni',
        style: 'Stil îmbrăcare',
        color: 'Culoare cremă',
        noColor: 'Nu se aplică (Naked)',
        extras: 'Decorațiuni extra',
        noExtras: 'Fără decorațiuni extra',
      },
      summary: {
        title: 'Rezumatul tortului tău',
        close: 'Închide',
        earliest: 'Disponibil cel mai devreme:',
        receipt: 'Bonul tău',
        estimate: 'Preț estimat',
        tiered:
          'Torturile etajate au de obicei niveluri-machetă și se stabilesc împreună cu cofetăria, deci nu se plătesc online. Trimite-ne tortul cu „Cere ofertă” și te sunăm noi.',
        print: 'Printează',
        edit: 'Modifică tortul',
        quote: 'Cere ofertă',
        pay: 'Comandă și plătește online',
      },
      checkout: {
        paymentsOff: `Plata online nu este încă activă. Te rugăm să ne suni la ${shopPhoneLocal} sau să ceri o ofertă din rezumatul tortului.`,
        tooMany: `Ai trimis multe comenzi în ultima oră. Te rugăm să ne suni la ${shopPhoneLocal}.`,
        network: `Nu am putut trimite comanda. Verifică conexiunea și încearcă din nou sau sună-ne la ${shopPhoneLocal}.`,
        testFailed: 'Plata de test nu a mers. Încearcă din nou.',
        titles: {
          form: 'Finalizează comanda',
          payment: 'Plată online',
          checking: 'Verificăm plata',
          pending: 'Plată în curs de confirmare',
          success: 'Comandă confirmată',
          failed: 'Plata nu a reușit',
        },
        close: 'Închide',
        name: 'Nume și prenume',
        phone: 'Telefon',
        email: 'E-mail',
        fulfillment: 'Ridicare sau livrare',
        address: 'Adresa de livrare',
        deliveryDate: 'Data livrării',
        pickupDate: 'Data ridicării',
        earliest: 'Cel mai devreme:',
        inscription: 'Mesaj pe tort (opțional)',
        characters: 'caractere',
        inscriptionPlaceholder: 'ex.: La mulți ani, Maria!',
        notes: 'Observații (opțional)',
        notesPlaceholder: 'Alergii, ora dorită, alte detalii',
        photoLabel: 'Poza pentru tort',
        photoRights:
          'Confirm că am dreptul să folosesc această poză (e poza mea sau am acordul celor din ea). Cofetăria poate refuza imaginile protejate, de exemplu personaje sau logo-uri.',
        photoPrivacy: 'Folosim poza doar pentru tortul tău și o ștergem automat la 30 de zile după data tortului.',
        accept: 'Am citit și accept',
        terms: 'termenii și condițiile',
        and: 'și',
        privacy: 'politica de confidențialitate',
        cake: 'Tort',
        pickup: 'Ridicare',
        delivery: 'Livrare',
        free: 'gratuit',
        total: 'Total de plată',
        sending: 'Se trimite comanda…',
        toPayment: 'Continuă spre plată',
        secure: 'Plata se face securizat, pe pagina procesatorului de plăți. Datele cardului nu ajung la noi.',
        testMode: 'Mod de test: nu se face nicio plată reală. Comanda e salvată în baza de date, marcată ca test.',
        order: 'Comanda',
        netopiaNote: 'Cu plata online pornită, aici se deschide pagina de plată cu cardul.',
        simulatePaid: 'Simulează plată reușită',
        simulateFailed: 'Simulează plată eșuată',
        checking: 'Verificăm plata…',
        notConfirmed: 'Plata nu a fost confirmată încă.',
        mayDelay: 'Confirmarea poate întârzia câteva minute. Vei primi un e-mail imediat ce o primim.',
        orderNumber: 'Numărul comenzii:',
        checkAgain: 'Verifică din nou',
        paid: 'Mulțumim! Comanda a fost plătită.',
        orderNo: 'Număr comandă:',
        emailSent: 'Ți-am trimis confirmarea pe e-mail.',
        readyOn: 'Tortul va fi gata pe',
        confirmationTo: 'Confirmarea va fi trimisă la',
        notFinished: 'Plata nu a fost finalizată.',
        tryOrCall: `Poți încerca din nou sau ne poți contacta la ${shopPhoneLocal}.`,
        tryAgain: 'Încearcă din nou',
      },
      quote: {
        reasons: {
          invalid: 'Verifică numele, telefonul și data.',
          too_many: 'Ai trimis multe mesaje în ultima oră. Te rugăm să ne suni la 0756 157 067.',
        },
        noName: 'Introdu numele tău.',
        badPhone: 'Introdu un număr de telefon valid (ex.: 0756 123 456).',
        failed: 'Mesajul nu a putut fi trimis. Încearcă din nou sau sună-ne la 0756 157 067.',
        thanks: 'Mulțumim! Am primit cererea ta.',
        callback: 'Te sunăm în curând cu oferta pentru tortul tău.',
        title: 'Cere ofertă',
        intro: 'Trimitem tortul de mai sus cofetăriei; te sunăm noi cu prețul final.',
        name: 'Nume *',
        phone: 'Telefon *',
        date: 'Data dorită',
        note: 'Mesaj (opțional)',
        notePlaceholder: 'Ex.: mesaj pe tort, alergii, idei de decor',
        send: 'Trimite cererea',
      },
      tiered: {
        message: (tiers) => `Bună ziua! Aș dori un tort cu ${tiers} niveluri, configurat pe site:`,
        subject: (tiers) => `Tort cu ${tiers} niveluri`,
        call: 'Sună-ne',
        whatsappDetail: 'cu tortul tău deja descris',
        email: 'E-mail',
        title: 'Torturile etajate se fac pe comandă specială',
        close: 'Închide',
        p1a: (tiers) => `Un tort cu ${tiers} niveluri are nevoie de o structură de susținere și, de obicei, unele niveluri sunt `,
        p1b: 'machete decorative',
        p1c: ' (îmbrăcate în cremă, ca restul tortului). Așa tortul arată impunător, fără să plătești la kg tot volumul.',
        p2: 'Câte niveluri sunt reale, câte porții ies și prețul final le stabilim împreună, de aceea torturile etajate nu se plătesc online. Poți continua configurarea în 3D și ne trimiți apoi tortul ales:',
        keepGoing: 'Continuă configurarea',
        quote: 'Cere ofertă pe site',
      },
    }
  },
  en: {
    // Header
    home: 'Home',
    shopNav: 'Menu',
    configuratorNav: 'Cake builder',
    weddingNav: 'Events Offer',
    cakes: 'Cakes',
    pastries: 'Pastries',
    cookies: 'Cookies',
    aboutNav: 'About',
    contactNav: 'Contact',
    
    // Hero
    heroTitle: 'Artisan Pastries, Made Fresh Daily',
    heroSubtitle: 'Discover elegance in every bite. Premium cakes and pastries made with love.',
    shopNow: 'Shop Now',
    
    // Best Sellers
    bestSellers: 'Best Sellers',
    bestSellersSubtitle: 'Our most loved products',
    viewDetails: 'View Details',

    // ===== LANDING PAGE (home) =====
    landing: {
      heroTagline: 'The place where French elegance meets German precision.',
      orderNow: 'Order Now',
      heroImageAlt: 'Two slices of layered sponge cake with chocolate glaze and cherries on a porcelain plate',
      aboutTitle: 'Artisan desserts made with love, for beauty',
      aboutP1: 'Our pastries combine knowledge of chemistry, classic confectionery techniques and the finest quality ingredients to create memorable desserts for you and your guests.',
      aboutP2: 'We love creating personalized desserts inspired by French and Romanian confectionery.',
      mostAppreciated: 'Our most appreciated products',
      faqTitle: 'Frequently asked questions',
      faq: [
        {
          title: 'Custom cakes',
          text: 'Yes, we make cakes with custom decoration and shape. We love putting our creativity to the test.'
        },
        {
          title: 'Delivery',
          text: `We offer delivery for our products. The fee in Cluj-Napoca is ${delivery.feeCluj} lei, and outside the city it is ${delivery.feeOutside} lei. Orders over ${delivery.freeThreshold} lei get free delivery.`
        },
        {
          title: 'Ingredients',
          text: 'We use only the finest quality ingredients and all products are handcrafted in our own laboratory.'
        },
        {
          title: 'Candybar',
          text: 'We make all the sweets for your event so you can enjoy the moments with your loved ones.'
        },
        {
          title: 'Artisanal',
          text: 'Our products are made in small batches to order so we can guarantee the same freshness and quality every time.'
        }
      ]
    },
    
    // Categories
    categories: 'Categories',
    categoriesSubtitle: 'Explore our collection',
    
    // Trust badges
    freshDaily: 'Fresh Daily',
    localIngredients: 'Local Ingredients',
    customOrders: 'Custom Orders',
    expressDelivery: 'Express Delivery',
    
    // Product
    selectSize: 'Select Size',
    selectFlavor: 'Select Flavor',
    quantity: 'Quantity',
    ingredients: 'Ingredients',
    allergens: 'Allergens',
    goesWellWith: 'Goes Well With',

    // Nutritional Info
    nutritionalInfo: 'Nutritional Information',
    per100g: 'per 100g',
    calories: 'Calories',
    fat: 'Fat',
    saturatedFat: 'Saturated Fat',
    carbs: 'Carbohydrates',
    sugars: 'Sugars',
    protein: 'Protein',
    salt: 'Salt',

    // Footer
    quickLinks: 'Quick Links',
    followUs: 'Follow Us',
    allRightsReserved: 'All rights reserved',
    legalInfo: 'Legal Information',
    termsAndConditions: 'Terms and Conditions',
    privacyPolicy: 'Privacy Policy',
    cookiePolicy: 'Cookie Policy',
    anpc: 'ANPC',
    euDispute: 'EU Dispute Resolution',
    newsletter: 'Newsletter',
    newsletterDescription: 'Subscribe for exclusive offers and news',
    newsletterNamePlaceholder: 'Your name',
    newsletterEmailPlaceholder: 'Your email address',
    newsletterSubscribe: 'Subscribe',
    newsletterAgree: 'I accept the',
    newsletterPrivacy: 'privacy policy',
    stayUpdated: 'Stay Updated',
    newsletterModalTitle: 'Subscribe to Our Newsletter',
    newsletterModalDescription: 'Get early access to new collections, exclusive offers, and special events.',
    newsletterButtonDescription: 'Stay informed about our latest news and exclusive offers.',

    // Common
    lei: 'RON',
    piece: 'piece',
    close: 'Close',

    // ===== CONTACT PAGE =====
    contact: {
      title: 'Contact Us',
      subtitle: 'We\'re here to help',
      formTitle: 'Send us a message',
      infoTitle: 'Contact Information',
      labels: {
        name: 'Full Name',
        email: 'Email',
        phone: 'Phone',
        subject: 'Subject',
        message: 'Message',
        address: 'Address',
        hours: 'Hours',
        orderDate: 'What date is the order for?',
        optional: 'optional'
      },
      placeholders: {
        contact: 'Which products, how many, pickup or delivery…',
        custom_cake: 'Flavour, decoration, message on the cake, allergies we should know about…',
        event: 'Type of event, venue and what you would like us to prepare…'
      },
      errors: {
        tooMany: 'We have already received several messages from this phone number. Please try again later or call us.',
        invalid: 'Please check the details you entered (for example, the date cannot be in the past).'
      },
      send: 'Send Message',
      success: 'Thank you! Your message has been sent successfully. We will contact you soon.',
      socialTitle: 'Follow Us',
      socialDescription: 'Stay updated with our latest creations'
    },
    location: {
      title: 'Where to find us',
      directions: 'Directions',
      viewOnMaps: 'View on Google Maps',
      followInstagram: 'Follow us on Instagram',
      special: 'Special hours'
    },
    footer: {
      legalNav: 'Legal information',
      terms: 'Terms',
      privacy: 'Privacy',
      cookies: 'Cookies',
      foodWaste: 'Food waste',
      salBadge: 'ANPC – Alternative dispute resolution (SAL)',
      solBadge: 'Online dispute resolution (EU)',
      tradeRegister: 'Trade Reg.'
    },

    // ===== ABOUT PAGE =====
    about: {
      title: 'About Odette',
      subtitle: 'Artisan Pastries from the Heart',
      story: {
        title: 'Our Story',
        text: 'Odette was born from a passion for fine pastries and the desire to bring joy through every creation. Started as a modest dream, today we are proud to offer the most delicious cakes and pastries in our city. Each product is made with premium ingredients and lots of love, respecting traditional recipes while constantly innovating.'
      },
      mission: {
        title: 'Our Mission',
        text: 'To create sweet and memorable moments for every customer, offering the highest quality products, made with passion and dedication.'
      },
      values: {
        title: 'Our Values',
        passion: {
          title: 'Passion',
          description: 'Every product is made with love and attention to detail'
        },
        quality: {
          title: 'Premium Quality',
          description: 'We use only the best ingredients, many of them imported'
        },
        customer: {
          title: 'Customer Oriented',
          description: 'Customer satisfaction is our number one priority'
        },
        freshness: {
          title: 'Freshness',
          description: 'Our products are prepared daily, fresh and delicious'
        }
      },
      team: {
        title: 'Our Team',
        description: 'We are a team of passionate pastry chefs, each with their own specialty and love for culinary arts.'
      },
      cta: 'Discover Our Products'
    },

    // ===== SHOP PAGE =====
    shop: {
      title: 'Products',
      subtitle: 'Discover our delicious products',
      loading: 'Loading products...',
      error: 'Error loading products',
      tryAgain: 'Try Again',
      all: 'All',
      noProducts: 'No products found in this category',
      productsCount: 'delicious products',
      galleryTitle: 'Designs models',
      flavorsTitle: 'Flavors',
      decorNote: 'The photos at the "Flavours" section are the standard decorations for each cake; we make custom decorations on request.',
      orderTitle: 'How do I order a cake?',
      orderCta: 'Contact us',
      configuratorText: 'Or design your cake in 3D, see the price instantly and order online.',
      configuratorCta: 'Open the cake builder',
      orderSteps: [
        {
          step: 'Step 1',
          title: 'Choose the flavor',
          text: 'We can make any of the flavors below in cake form. You just have to decide which one you like best and which your guests would enjoy.'
        },
        {
          step: 'Step 2',
          title: 'Choose the size',
          text: 'The size depends on the number of guests. A slice of cake is roughly 100-120g; multiply that by the number of guests to find the weight you need.'
        },
        {
          step: 'Step 3',
          title: 'Choose the decoration',
          text: 'We love trying new decorations and enjoy a challenge. So pick any decor from Pinterest or the internet and let us talk about how we can make the cake of your dreams.'
        },
        {
          step: 'Step 4',
          title: 'Contact us',
          text: 'Write to us and we will settle all the details of your order together.',
          link: '/contact'
        }
      ]
    },

    // ===== COMMON UI =====
    common: {
      loading: 'Loading...',
      error: 'An error occurred',
      tryAgain: 'Try Again',
      save: 'Save',
      cancel: 'Cancel',
      confirm: 'Confirm',
      anyTime: 'Any time',
      minimumNextDay: '(minimum next-day)'
    },

    // ===== COOKIE CONSENT =====
    cookieConsent: {
      // Banner
      bannerTitle: 'We use cookies',
      bannerDescription: 'We use cookies to improve your experience on our website. Essential cookies are necessary for the site to function, while optional cookies help us analyze traffic and personalize content.',
      learnMore: 'Learn more about our cookie policy',
      acceptAll: 'Accept all',
      rejectAll: 'Reject optional',
      managePreferences: 'Customize',

      // Preferences Modal
      preferencesTitle: 'Cookie Preferences',
      preferencesDescription: 'Choose which types of cookies you accept. Essential cookies are required for the website to function.',
      savePreferences: 'Save preferences',
      alwaysActive: 'Always active',

      // Categories
      essentialTitle: 'Essential Cookies',
      essentialDescription: 'Required for basic website functionality. Includes authentication, shopping cart, and security. Cannot be disabled.',
      analyticsTitle: 'Analytics Cookies',
      analyticsDescription: 'Help us understand how our website is used by collecting anonymous information about visits and behavior.',
      marketingTitle: 'Marketing Cookies',
      marketingDescription: 'Used to display relevant advertisements on other websites and social media platforms.',

      // Footer link
      manageCookies: 'Manage cookies'
    },
    // ===== CONFIGURATOR DE TORT (/configurator-tort, src/configurator/) =====
    // Numele opțiunilor (forme, culori, decoruri) stau în supabase/functions/_shared/cake.ts:
    // le folosesc și funcțiile de plată, pentru bon și e-mailuri.
    configurator: {
      page: {
        loading: 'Loading the 3D preview…',
        title: 'Custom cake configurator',
        subtitle: 'Personalise every detail and explore the inside of your cake in 3D',
        estimate: 'Estimated price',
      },
      canvas: {
        hint: 'Drag to rotate · Scroll to zoom',
        flavors: 'Quick flavour',
        view3d: '3D view',
        viewTop: 'Top view',
        resetView: 'Reset view',
        rotate: 'Rotate',
        rotateStop: 'Stop rotating the cake',
        rotateStart: 'Start rotating the cake',
        cutaway: 'Inside view',
        cutawayOn: 'Cut slice shown — click for the whole cake',
        cutawayOff: 'Whole cake — click to cut a slice',
        replay: 'Replay the slice animation',
      },
      panel: {
        steps: ['Shape', 'Tiers', 'Flavour', 'Finish', 'Extras'],
        stepsNav: 'Configurator steps',
        step: 'Step',
        included: 'included',
        from: 'from',
        shapeSize: 'Shape and Size',
        shape: 'Shape',
        size: 'Size',
        tiersTitle: 'Number of Tiers',
        tiersGroup: 'Number of tiers',
        unavailable: 'not available for this shape',
        flavorTitle: 'Flavour: your favourite cake',
        flavor: 'Flavour',
        decorTitle: 'Finish and Outside Colour',
        style: 'Outside finish',
        color: 'Outside cream colour',
        extraTitle: 'Extra Decorations and Toppings',
        extraGroup: 'Extra decorations',
        photoTitle: 'Photo for the cake',
        photoChoose: 'Choose photo',
        photoChange: 'Change photo',
        photoWorking: 'Preparing the photo…',
        photoHint: 'JPEG, PNG or WebP. You see it on the cake straight away; it is only sent with your order.',
        photoTooLarge: 'The photo is too large (25 MB at most). Please try another one.',
        photoUnreadable: 'We could not read the photo. Please try a JPEG, PNG or WebP.',
        photoTiered: 'For tiered cakes, send us the photo on WhatsApp together with your quote request.',
        photoPreview: 'Chosen photo',
        selected: 'Selected',
        summary: 'See your cake summary',
        summaryShort: 'See the summary',
        estimate: 'Estimated price',
        earliest: 'Earliest available:',
        reset: 'Reset the configuration',
      },
      rows: {
        shape: 'Shape',
        size: 'Size',
        tiers: 'Tiers',
        flavor: 'Flavour',
        allergens: 'Allergens',
        style: 'Finish',
        color: 'Cream colour',
        noColor: 'Not applicable (Naked)',
        extras: 'Extra decorations',
        noExtras: 'No extra decorations',
      },
      summary: {
        title: 'Your cake summary',
        close: 'Close',
        earliest: 'Earliest available:',
        receipt: 'Your receipt',
        estimate: 'Estimated price',
        tiered:
          'Tiered cakes usually have dummy tiers and are arranged with the bakery, so they can’t be paid online. Send us your cake with “Request a quote” and we’ll call you.',
        print: 'Print',
        edit: 'Edit the cake',
        quote: 'Request a quote',
        pay: 'Order and pay online',
      },
      checkout: {
        paymentsOff: `Online payment is not active yet. Please call us on +40 756 157 067 or request a quote from the cake summary.`,
        tooMany: 'You have placed many orders in the last hour. Please call us on +40 756 157 067.',
        network: 'We could not send the order. Check your connection and try again, or call us on +40 756 157 067.',
        testFailed: 'The test payment did not work. Please try again.',
        titles: {
          form: 'Complete your order',
          payment: 'Online payment',
          checking: 'Checking the payment',
          pending: 'Payment being confirmed',
          success: 'Order confirmed',
          failed: 'Payment failed',
        },
        close: 'Close',
        name: 'Full name',
        phone: 'Phone',
        email: 'Email',
        fulfillment: 'Pick-up or delivery',
        address: 'Delivery address',
        deliveryDate: 'Delivery date',
        pickupDate: 'Pick-up date',
        earliest: 'Earliest:',
        inscription: 'Message on the cake (optional)',
        characters: 'characters',
        inscriptionPlaceholder: 'e.g. Happy birthday, Maria!',
        notes: 'Notes (optional)',
        notesPlaceholder: 'Allergies, preferred time, other details',
        photoLabel: 'Photo for the cake',
        photoRights:
          'I confirm that I have the right to use this photo (it is mine or I have the consent of the people in it). The bakery may refuse protected images, such as characters or logos.',
        photoPrivacy: 'We use the photo only for your cake and delete it automatically 30 days after the cake date.',
        accept: 'I have read and accept the',
        terms: 'terms and conditions',
        and: 'and the',
        privacy: 'privacy policy',
        cake: 'Cake',
        pickup: 'Pick-up',
        delivery: 'Delivery',
        free: 'free',
        total: 'Total to pay',
        sending: 'Sending the order…',
        toPayment: 'Continue to payment',
        secure: 'Payment is processed securely on the payment provider’s page. Your card details never reach us.',
        testMode: 'Test mode: no real payment is made. The order is saved in the database, marked as a test.',
        order: 'Order',
        netopiaNote: 'With online payment switched on, the card payment page opens here.',
        simulatePaid: 'Simulate a successful payment',
        simulateFailed: 'Simulate a failed payment',
        checking: 'Checking the payment…',
        notConfirmed: 'The payment has not been confirmed yet.',
        mayDelay: 'Confirmation can take a few minutes. You will get an email as soon as we receive it.',
        orderNumber: 'Order number:',
        checkAgain: 'Check again',
        paid: 'Thank you! Your order has been paid.',
        orderNo: 'Order number:',
        emailSent: 'We have emailed you the confirmation.',
        readyOn: 'Your cake will be ready on',
        confirmationTo: 'The confirmation will be sent to',
        notFinished: 'The payment was not completed.',
        tryOrCall: 'You can try again or contact us on +40 756 157 067.',
        tryAgain: 'Try again',
      },
      quote: {
        reasons: {
          invalid: 'Check your name, phone number and date.',
          too_many: 'You have sent many messages in the last hour. Please call us on +40 756 157 067.',
        },
        noName: 'Enter your name.',
        badPhone: 'Enter a valid phone number (e.g. 0756 123 456).',
        failed: 'The message could not be sent. Try again or call us on +40 756 157 067.',
        thanks: 'Thank you! We have received your request.',
        callback: 'We will call you soon with a quote for your cake.',
        title: 'Request a quote',
        intro: 'We send the cake above to the bakery and call you back with the final price.',
        name: 'Name *',
        phone: 'Phone *',
        date: 'Preferred date',
        note: 'Message (optional)',
        notePlaceholder: 'E.g. message on the cake, allergies, decoration ideas',
        send: 'Send the request',
      },
      tiered: {
        message: (tiers) => `Hello! I would like a ${tiers}-tier cake, configured on your website:`,
        subject: (tiers) => `${tiers}-tier cake`,
        call: 'Call us',
        whatsappDetail: 'with your cake already described',
        email: 'Email',
        title: 'Tiered cakes are made to special order',
        close: 'Close',
        p1a: (tiers) => `A ${tiers}-tier cake needs a support structure and some tiers are usually `,
        p1b: 'decorative dummies',
        p1c: ' (covered in cream like the rest of the cake). The cake looks impressive without you paying by the kg for all of it.',
        p2: 'How many tiers are real, how many servings it gives and the final price are agreed together, so tiered cakes can’t be paid online. You can keep configuring in 3D and then send us your cake:',
        keepGoing: 'Keep configuring',
        quote: 'Request a quote here',
      },
    }
  }
};