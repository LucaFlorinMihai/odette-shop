import { siteConfig } from './siteConfig';

const { delivery } = siteConfig;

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
    }
  }
};