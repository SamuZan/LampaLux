# Fonti dei dati

<!-- File generato da `npm run sources` a partire da src/data/sources.json: non modificarlo a mano. -->

> **In English:** this is the list of every source behind the data Lampalux uses (bulb lumens, filament translucency, colour tables, light levels). It is generated from `src/data/sources.json` and is in Italian: titles, publishers and URLs are as published, the notes are in Italian. Each entry lists title, publisher, URL, type, date consulted, licence or terms, data used, reliability (*alta* = high, *media* = medium, *bassa* = low) and notes.

Ogni numero usato da Lampalux (lumen delle lampadine, trasparenza dei filamenti, tabelle di colore, livelli di luce) rimanda a una di queste fonti tramite il campo `sourceIds`.

- **Affidabilità**: alta = dato ufficiale del produttore o di un ente; media = community o valori tipici; bassa = stima.
- **Verificato / stimato**: una voce è *verificata* se almeno una sua fonte è una scheda tecnica, una documentazione del produttore o una tabella ufficiale; altrimenti è *stimata*.
- Le simulazioni sono stime (circa ±20–30% senza calibrazione) e i dati dei produttori possono cambiare nel tempo.

## Riepilogo

- Fonti registrate: 205 (affidabilità alta 177, media 16, bassa 12)
- Consultazione più vecchia: 2026-10-30
- Fonti non ancora usate da nessuna voce: 9

## Lampadine

### <a id="fonte-parmida-cob-usb-scheda"></a>6.5 FT 5V USB COB LED Strip Light Kit – specification sheet

| Campo | Valore |
|---|---|
| Id | `parmida-cob-usb-scheda` |
| Editore | Parmida LED Technologies |
| Link | <https://cdn.shopify.com/s/files/1/0023/4225/6707/files/Strip_Lights_-_USB_kit_-_specification_sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Codici, potenza, flusso, tensione, corrente della presa USB, temperatura di colore, angolo del fascio, misure, tasti sul cavo |
| Voci che la usano | 1 |
| Note | PDF letto il 2026-12-30. Misure in pollici convertite in millimetri. I tasti sul cavo si vedono nella foto della scheda. |

### <a id="fonte-newgarden-catalogo-2026"></a>Catalogo New Garden 2026 – Lapera

| Campo | Valore |
|---|---|
| Id | `newgarden-catalogo-2026` |
| Editore | Newgarden |
| Link | <https://newgarden.es/catalogo/NEWGARDEN2026.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-29 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Conferma di codice, flusso, telecomando e uso in un portalampada senza corrente (l'attacco non alimenta e non ricarica la lampadina) |
| Voci che la usano | 1 |
| Note | Pagina della Lapera, intorno a pagina 167 del PDF. |

### <a id="fonte-newgarden-lapera-scheda"></a>Datasheet / Ficha técnica – Lapera Bulb Battery A60 E27 (LUMLPR070BXWLNW)

| Campo | Valore |
|---|---|
| Id | `newgarden-lapera-scheda` |
| Editore | Newgarden |
| Link | <https://www.kliklik.be/wp-content/uploads/2026/02/LAPERA-BULB-BATTERY-A60_LUMLPR070BXWLNW.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Codice, attacco, misure, peso netto, potenza, flusso, temperature di colore, CRI, angolo del fascio, batteria, autonomia, ricarica USB-C, telecomando, temperatura d'uso |
| Voci che la usano | 2 |
| Note | Scheda del produttore, scaricata dal sito del rivenditore KliKliK. Autonomia e potenza dichiarate non tornano con la capacità della batteria (3,7 V × 2000 mAh ≈ 7,4 Wh contro 3,5 W × 6 h = 21 Wh): i valori sono riportati come dichiarati. |

### <a id="fonte-ledvance-mag-led-ring-p-dichiarazione-ue"></a>EU Declaration of Conformity 2026 / 9C1-4417229-EN-00 – MAG LED RING P

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-dichiarazione-ue` |
| Editore | LEDVANCE GmbH |
| Link | <https://www.ledvance.com/00_Free_To_Use/asset-13365237_mag_led_ring_p_lum.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | Conformità UE (2014/35/UE, 2014/30/UE, 2009/125/CE, 2011/65/UE) dei modelli AC89944 (12 W), AC89943 (16 W) e AC89942 (22 W) |
| Voci che la usano | 6 |
| Note | PDF letto il 2026-12-22, dichiarazione del 29 gennaio 2026. Il tipo di prodotto indicato è «LED emergency luminaire». |

### <a id="fonte-paulmann-70455-fiche"></a>Fiche technique 70455 – Strip USB LED 0,3m 1,5W 200lm/m 6000K

| Campo | Valore |
|---|---|
| Id | `paulmann-70455-fiche` |
| Editore | Paulmann Licht GmbH |
| Link | <https://materielelectrique.com/content/fichiers_produits/paulmann/fiche-technique-70455-fr-d41bc36c.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Conferma di flusso, potenza, tensione a 5 V e misure |
| Voci che la usano | 1 |
| Note | Scheda del produttore distribuita dal rivenditore materielelectrique.com. |

### <a id="fonte-ledvance-flex-cob-usb-foglio"></a>FLEX COB USB TYPE A / TYPE C 1.5M 830 – foglio di istruzioni

| Campo | Valore |
|---|---|
| Id | `ledvance-flex-cob-usb-foglio` |
| Editore | LEDVANCE GmbH |
| Link | <https://www.ledvance.com/media/resource/original/asset-13301215> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Codici EAN, potenza, flusso, temperatura di colore, tensione, corrente, angolo del fascio, misure, divieto di uso coperta o incassata |
| Voci che la usano | 1 |
| Note | PDF letto il 2026-12-30. Le schede prodotto sul sito LEDVANCE rifiutano la lettura automatica (403). |

### <a id="fonte-philips-led-classic-g93-e27-806-scheda"></a>Foglio prodotto Philips LED classic 60W G93 E27 (EAN 8718696742457)

| Campo | Valore |
|---|---|
| Id | `philips-led-classic-g93-e27-806-scheda` |
| Editore | Signify |
| Link | <https://www.assets.signify.com/is/content/Signify/IT.it_IT.8718696742457> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 1825194, da cui vengono i valori numerici. |

### <a id="fonte-philips-warmglow-gu10-345-scheda"></a>Foglio prodotto Philips LED WarmGlow GU10 (EAN 8718699774233)

| Campo | Valore |
|---|---|
| Id | `philips-warmglow-gu10-345-scheda` |
| Editore | Signify |
| Link | <https://www.assets.signify.com/is/content/Signify/IT.it_IT.8718699774233> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 387455, da cui vengono i valori numerici. |

### <a id="fonte-govee-h6008-pagina"></a>Govee A19 Smart LED Light Bulbs E27 800lm (H6008)

| Campo | Valore |
|---|---|
| Id | `govee-h6008-pagina` |
| Editore | Govee EU |
| Link | <https://eu.govee.com/products/govee-smart-led-bulb> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 1559024, da cui vengono i valori numerici. |

### <a id="fonte-hue-white-a67-e27-1600-pagina"></a>Hue White A67 E27 1600

| Campo | Valore |
|---|---|
| Id | `hue-white-a67-e27-1600-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-a67-lampadina-connessa-e27-1600/8720169363885> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2187069, da cui vengono i valori numerici. |

### <a id="fonte-hue-wa-a60-e27-1100-pagina"></a>Hue White Ambiance A60 E27 1100

| Campo | Valore |
|---|---|
| Id | `hue-wa-a60-e27-1100-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-ambiance-a60-lampadina-connessa-e27-1100/8720169364868> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2476111, da cui vengono i valori numerici. |

### <a id="fonte-hue-wa-filament-st72-e27-pagina"></a>Hue White Ambiance Filament ST72 E27

| Campo | Valore |
|---|---|
| Id | `hue-wa-filament-st72-e27-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-ambiance-filament-st72-edison-lampadina-connessa-e27/8719514301504> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 400278, da cui vengono i valori numerici. |

### <a id="fonte-hue-wca-a60-e27-1100-pagina"></a>Hue White and Color Ambiance A60 E27 1100

| Campo | Valore |
|---|---|
| Id | `hue-wca-a60-e27-1100-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-and-color-ambiance-a60-e27-smart-bulb-1100/8719514291171> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 1522883, da cui vengono i valori numerici. |

### <a id="fonte-hue-wca-gu10-pagina"></a>Hue White and Color Ambiance GU10

| Campo | Valore |
|---|---|
| Id | `hue-wca-gu10-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-and-color-ambiance-gu10-faretto-connesso-confezione-da-2/8720169229815> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 1805047, da cui vengono i valori numerici. |

### <a id="fonte-hue-wca-sferetta-e14-pagina"></a>Hue White and Color Ambiance sferetta E14

| Campo | Valore |
|---|---|
| Id | `hue-wca-sferetta-e14-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-and-color-ambiance-sferetta-lampadina-connessa-e14-confezione-da-2/8719514491281> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 1403021, da cui vengono i valori numerici. |

### <a id="fonte-hue-white-filament-a60-e27-pagina"></a>Hue White Filament A60 E27

| Campo | Valore |
|---|---|
| Id | `hue-white-filament-a60-e27-pagina` |
| Editore | Signify (Philips Hue) |
| Link | <https://www.philips-hue.com/it-it/p/hue-white-filament-a60-lampadina-connessa-e27/8719514342941> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 429840, da cui vengono i valori numerici. |

### <a id="fonte-ikea-kajplats-e14-806-colore-pagina"></a>KAJPLATS lampadina LED E14 806 lumen, colore e spettro bianco

| Campo | Valore |
|---|---|
| Id | `ikea-kajplats-e14-806-colore-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/kajplats-lampadina-a-led-e14-806-lumen-smart-colore-e-spettro-bianco-globo-opalino-40608572/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2320902, da cui vengono i valori numerici. |

### <a id="fonte-ikea-kajplats-e27-1055-colore-pagina"></a>KAJPLATS lampadina LED E27 1055 lumen, colore e spettro bianco

| Campo | Valore |
|---|---|
| Id | `ikea-kajplats-e27-1055-colore-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/kajplats-lampadina-a-led-e27-1055-lumen-smart-colore-e-spettro-bianco-globo-bianco-opalino-70608575/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2320819, da cui vengono i valori numerici. |

### <a id="fonte-ikea-kajplats-e27-806-globo-trasparente-pagina"></a>KAJPLATS lampadina LED E27 806 lumen, spettro bianco, globo trasparente 95 mm

| Campo | Valore |
|---|---|
| Id | `ikea-kajplats-e27-806-globo-trasparente-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/kajplats-lampadina-a-led-e27-806-lumen-smart-spettro-bianco-trasparente-globo-30611481/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2320945, da cui vengono i valori numerici. |

### <a id="fonte-ikea-kajplats-gu10-470-colore-pagina"></a>KAJPLATS lampadina LED GU10 470 lm, colore e spettro bianco

| Campo | Valore |
|---|---|
| Id | `ikea-kajplats-gu10-470-colore-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/kajplats-lampadina-a-led-gu10-470-lm-smart-colore-e-spettro-bianco-10608578/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2320936, da cui vengono i valori numerici. |

### <a id="fonte-ikea-kajplats-gu10-575-bianco-pagina"></a>KAJPLATS lampadina LED GU10 575 lumen, spettro bianco

| Campo | Valore |
|---|---|
| Id | `ikea-kajplats-gu10-575-bianco-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/kajplats-lampadina-led-gu10-575-lumen-smart-spettro-bianco-50611442/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2320837, da cui vengono i valori numerici. |

### <a id="fonte-ledvance-mag-led-ring-p-16w-pagina"></a>MAG LED RING P 16W ML 83040 AC – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-16w-pagina` |
| Editore | LEDVANCE GmbH |
| Link | <https://www.ledvance.com/shortlink/4099854756788> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | 16 W; 2240 lm a 3000 K e 2400 lm a 4000 K; Ra > 80; 160°; Ø 180 × 31 mm; classe II; IP20 |
| Voci che la usano | 2 |
| Note | Pagina letta da un agente di lettura web il 2026-12-22; valori uguali a quelli della tabella delle istruzioni, letta direttamente. |

### <a id="fonte-ledvance-mag-led-ring-p-istruzioni"></a>MAGNETIC LED RING P AC – istruzioni G11257953

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-istruzioni` |
| Editore | LEDVANCE |
| Link | <https://www.ledvance.com/00_Free_To_Use/asset-13359432_g11257953_mag_led_ring_p.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | Misure, potenze, lumen, CCT, Ra e fascio dei tre modelli; marcatura CE; classe II; 3 viti nella confezione; montaggio a soffitto o a parete dentro una plafoniera richiusa con la sua calotta; montaggio in basso con la luce verso l’alto barrato; diametro della plafoniera (200-300, 250-350, 300-400 mm) |
| Voci che la usano | 18 |
| Note | Istruzioni a figure, guardate a vista il 2026-12-22. Non contengono avvertenze «non coprire», pittogrammi per le superfici infiammabili o distanze minime. Non parlano di apparecchi stampati in plastica. |

### <a id="fonte-nanoleaf-essentials-lightstrip-2m-scheda"></a>Nanoleaf Essentials Smart LED Lightstrips – Product Specifications

| Campo | Valore |
|---|---|
| Id | `nanoleaf-essentials-lightstrip-2m-scheda` |
| Editore | Nanoleaf |
| Link | <https://cdn.shopify.com/s/files/1/0573/3207/2636/files/Nanoleaf_Essentials_-_Lightstrips_-_SKUs_spec_sheet_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Luminosità media, potenza per 2 m, intervallo CCT, larghezza e lunghezza della striscia, configurazione dei colori |
| Voci che la usano | 1 |

### <a id="fonte-ledvance-flex-tv-mood-light-usb-scheda"></a>Product datasheet – FLEX TV Mood Light 3500K USB

| Campo | Valore |
|---|---|
| Id | `ledvance-flex-tv-mood-light-usb-scheda` |
| Editore | LEDVANCE GmbH |
| Link | <https://blob-cdn.lampa.lv/b9/b9fecf1fd6623899549a3a2047fa70aff6914c35.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Codice, potenza, tensione, corrente, flusso, temperatura di colore, CRI, angolo del fascio, misure, dimmerabilità |
| Voci che la usano | 1 |
| Note | Scheda del produttore (11 ottobre 2023) distribuita dal rivenditore lampa.lv. Flusso, potenza ed efficienza dichiarati non sono coerenti tra loro: vedi la nota della voce. |

### <a id="fonte-ledvance-mag-led-ring-p-12w-scheda"></a>Product datasheet – MAG LED RING P 12W ML 83040 AC

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-12w-scheda` |
| Editore | LEDVANCE GmbH (PDF distribuito da RS) |
| Link | <https://docs.rs-online.com/2772/A700000015977113.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | 12 W; 1680 lm a 3000 K e 1800 lm a 4000 K; Ra > 80; 160°; Ø 130 × 31 mm; 220-240 V; classe II; IP20; driver integrato; 3 magneti e viti |
| Voci che la usano | 2 |
| Note | Testo del PDF letto il 2026-12-22. Scheda del 17 luglio 2026. |

### <a id="fonte-ledvance-mag-led-ring-p-22w-scheda"></a>Product datasheet – MAG LED RING P 22W ML 83040 AC

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-22w-scheda` |
| Editore | LEDVANCE GmbH (PDF distribuito da RS) |
| Link | <https://docs.rs-online.com/5c7c/A700000015977072.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | 22 W; 3080 lm a 3000 K e 3300 lm a 4000 K; Ra > 80; 160°; Ø 230 × 31 mm; 220-240 V; classe II; IP20; driver integrato; 3 magneti e viti |
| Voci che la usano | 2 |
| Note | Testo del PDF letto il 2026-12-22. Scheda del 17 luglio 2026. |

### <a id="fonte-osram-halopin-pro-33w-240v-g9-scheda"></a>Product datasheet HALOPIN PRO 33 W 240 V G9

| Campo | Valore |
|---|---|
| Id | `osram-halopin-pro-33w-240v-g9-scheda` |
| Editore | OSRAM / LEDVANCE (PDF distribuito da RS Components) |
| Link | <https://assets.rs-online.com/v1699568689/Datasheets/5d0426d267e7d3f12984860c86eb5190.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Potenza, flusso, CCT, Ra, diametro, lunghezza, dimmerabilità di una lampada alogena (riferimento per i controlli termici) |
| Voci che la usano | 1 |

### <a id="fonte-ledvance-classic-a60-p-8-5w-827-e27-scheda"></a>Product datasheet LED Classic A 60 P 8.5W 827 Frosted E27

| Campo | Valore |
|---|---|
| Id | `ledvance-classic-a60-p-8-5w-827-e27-scheda` |
| Editore | LEDVANCE GmbH (PDF distribuito da Rexel Belgium) |
| Link | <https://netstore.rexel.be/IBSSharedResources/MD22/DOCUMENTS/LDV/4099854049088_led_classic_a_60_p_8.5w_827_frosted_e27_en.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Potenza, flusso, CCT, Ra, angolo del fascio, dimensioni, temperatura al punto tc, dimmerabilità, ID EPREL |
| Voci che la usano | 1 |

### <a id="fonte-ledvance-parathom-par16-4-3w-827-gu10-scheda"></a>Product datasheet LED PAR 16 50 36° P 4.3W 827 GU10

| Campo | Valore |
|---|---|
| Id | `ledvance-parathom-par16-4-3w-827-gu10-scheda` |
| Editore | LEDVANCE GmbH (PDF distribuito da un rivenditore) |
| Link | <https://res.cloudinary.com/evoleska/image/upload/v1705042561/bwoh0drypgdiodejnscn.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Potenza, flusso, CCT, Ra, angolo del fascio, dimensioni, temperatura al punto tc, dimmerabilità, ID EPREL |
| Voci che la usano | 1 |

### <a id="fonte-ledvance-smart-wifi-classic-multicolour-60-e27-scheda"></a>Product datasheet SMART+ WiFi Classic 60 9 W/2700…6500K E27 (Multicolour, EAN 4058075521438)

| Campo | Valore |
|---|---|
| Id | `ledvance-smart-wifi-classic-multicolour-60-e27-scheda` |
| Editore | LEDVANCE GmbH (PDF distribuito da un rivenditore) |
| Link | <https://elektrikstore.hu/shop_ordered/43788/pic/Adatlap/Ledvance/LEDVANCE_4058075521438.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Potenza, flusso, intervallo CCT, Ra, dimensioni, colori RGBW, dimmerabilità |
| Voci che la usano | 1 |

### <a id="fonte-paulmann-70455-foglio"></a>Produktdatenblatt 70455 – Function USB-Strip 30cm Tageslichtweiß

| Campo | Valore |
|---|---|
| Id | `paulmann-70455-foglio` |
| Editore | Paulmann Licht GmbH |
| Link | <https://static.toom.de/produkte/docs/PDB/produktdatenblatt_9210127.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Codice, potenza, flusso, temperatura di colore, tensione, spina USB, misure, dimmerabilità |
| Voci che la usano | 1 |
| Note | Foglio del produttore (20 settembre 2017) distribuito dal rivenditore toom. |

### <a id="fonte-ledvance-mag-led-ring-p-sicurezza"></a>Safety Insert G11266700

| Campo | Valore |
|---|---|
| Id | `ledvance-mag-led-ring-p-sicurezza` |
| Editore | LEDVANCE |
| Link | <https://www.ledvance.com/00_Free_To_Use/asset-13354817_safety_insert_g11266700.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati |
| Dati usati | Collegamento solo da persona qualificata; cavo non sostituibile; distanza dei magneti da pacemaker e defibrillatori; nessun limite su copertura, superfici o distanze |
| Voci che la usano | 6 |
| Note | Foglio multilingue letto con pdftotext il 2026-12-22. Citato nella scheda del prodotto. |

### <a id="fonte-eprel-1021250"></a>Scheda informativa del prodotto EPREL 1021250 – V-TAC 7497

| Campo | Valore |
|---|---|
| Id | `eprel-1021250` |
| Editore | V-TAC Europe Ltd, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1021250_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1021250). Versione 2. |

### <a id="fonte-eprel-1218798"></a>Scheda informativa del prodotto EPREL 1218798 – tp-link Tapo L630

| Campo | Valore |
|---|---|
| Id | `eprel-1218798` |
| Editore | TP-Link Deutschland GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1218798_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1218798). Versione 2. |

### <a id="fonte-eprel-1227657"></a>Scheda informativa del prodotto EPREL 1227657 – YEELIGHT YLQPD-0011

| Campo | Valore |
|---|---|
| Id | `eprel-1227657` |
| Editore | Yeelight Germany GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1227657_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1227657). Versione 1. |

### <a id="fonte-eprel-1227765"></a>Scheda informativa del prodotto EPREL 1227765 – V-TAC 7390

| Campo | Valore |
|---|---|
| Id | `eprel-1227765` |
| Editore | V-TAC Europe Ltd, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1227765_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1227765). Versione 2. |

### <a id="fonte-eprel-1343226"></a>Scheda informativa del prodotto EPREL 1343226 – Nanoleaf NL67E200

| Campo | Valore |
|---|---|
| Id | `eprel-1343226` |
| Editore | NANOLEAF EUROPE SAS, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1343226_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1343226). Versione 2. |

### <a id="fonte-eprel-1403021"></a>Scheda informativa del prodotto EPREL 1403021 – PHILIPS 9290035736

| Campo | Valore |
|---|---|
| Id | `eprel-1403021` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1403021_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1403021). Versione 2. |

### <a id="fonte-eprel-1438602"></a>Scheda informativa del prodotto EPREL 1438602 – tp-link Tapo L530E 3.0

| Campo | Valore |
|---|---|
| Id | `eprel-1438602` |
| Editore | TP-Link Deutschland GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1438602_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1438602). Versione 3. |

### <a id="fonte-eprel-1522883"></a>Scheda informativa del prodotto EPREL 1522883 – PHILIPS 9290024688A

| Campo | Valore |
|---|---|
| Id | `eprel-1522883` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1522883_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1522883). Versione 2. |

### <a id="fonte-eprel-1539583"></a>Scheda informativa del prodotto EPREL 1539583 – tp-link Tapo L510E 3.0

| Campo | Valore |
|---|---|
| Id | `eprel-1539583` |
| Editore | TP-Link Deutschland GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1539583_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1539583). Versione 3. |

### <a id="fonte-eprel-1559024"></a>Scheda informativa del prodotto EPREL 1559024 – GOVEE MOMENTS (DE) HANDEL GmbH H6008

| Campo | Valore |
|---|---|
| Id | `eprel-1559024` |
| Editore | GOVEE MOMENTS (DE) HANDEL GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1559024_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1559024). Versione 4. |

### <a id="fonte-eprel-1730157"></a>Scheda informativa del prodotto EPREL 1730157 – Govee H6006

| Campo | Valore |
|---|---|
| Id | `eprel-1730157` |
| Editore | GOVEE MOMENTS (DE) HANDEL GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1730157_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1730157). Versione 3. |

### <a id="fonte-eprel-1805047"></a>Scheda informativa del prodotto EPREL 1805047 – PHILIPS 9290036665

| Campo | Valore |
|---|---|
| Id | `eprel-1805047` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1805047_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1805047). Versione 1. |

### <a id="fonte-eprel-1825194"></a>Scheda informativa del prodotto EPREL 1825194 – PHILIPS 8718696742457

| Campo | Valore |
|---|---|
| Id | `eprel-1825194` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_1825194_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/1825194). Versione 3. |

### <a id="fonte-eprel-2029501"></a>Scheda informativa del prodotto EPREL 2029501 – IKEA LED2313G5K4

| Campo | Valore |
|---|---|
| Id | `eprel-2029501` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2029501_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2029501). Versione 2. |

### <a id="fonte-eprel-2187069"></a>Scheda informativa del prodotto EPREL 2187069 – PHILIPS 9290038562

| Campo | Valore |
|---|---|
| Id | `eprel-2187069` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2187069_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2187069). Versione 1. |

### <a id="fonte-eprel-2300633"></a>Scheda informativa del prodotto EPREL 2300633 – Nanoleaf NL75K2E00

| Campo | Valore |
|---|---|
| Id | `eprel-2300633` |
| Editore | NANOLEAF EUROPE SAS, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2300633_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2300633). Versione 1. |

### <a id="fonte-eprel-2320819"></a>Scheda informativa del prodotto EPREL 2320819 – IKEA LED2405G8

| Campo | Valore |
|---|---|
| Id | `eprel-2320819` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2320819_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2320819). Versione 1. |

### <a id="fonte-eprel-2320837"></a>Scheda informativa del prodotto EPREL 2320837 – IKEA LED2403R5

| Campo | Valore |
|---|---|
| Id | `eprel-2320837` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2320837_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2320837). Versione 1. |

### <a id="fonte-eprel-2320902"></a>Scheda informativa del prodotto EPREL 2320902 – IKEA LED2409G6

| Campo | Valore |
|---|---|
| Id | `eprel-2320902` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2320902_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2320902). Versione 1. |

### <a id="fonte-eprel-2320936"></a>Scheda informativa del prodotto EPREL 2320936 – IKEA LED2410R5

| Campo | Valore |
|---|---|
| Id | `eprel-2320936` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2320936_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2320936). Versione 1. |

### <a id="fonte-eprel-2320945"></a>Scheda informativa del prodotto EPREL 2320945 – IKEA LED2401G5

| Campo | Valore |
|---|---|
| Id | `eprel-2320945` |
| Editore | IKEA of Sweden AB, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2320945_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2320945). Versione 1. |

### <a id="fonte-eprel-2476111"></a>Scheda informativa del prodotto EPREL 2476111 – PHILIPS 9290038549A

| Campo | Valore |
|---|---|
| Id | `eprel-2476111` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2476111_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2476111). Versione 1. |

### <a id="fonte-eprel-2726276"></a>Scheda informativa del prodotto EPREL 2726276 – Shelly Shelly Duo Bulb E27 Gen3

| Campo | Valore |
|---|---|
| Id | `eprel-2726276` |
| Editore | Shelly Europe Ltd., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2726276_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2726276). Versione 1. |

### <a id="fonte-eprel-2726296"></a>Scheda informativa del prodotto EPREL 2726296 – Shelly Shelly Multicolor Bulb E27 Gen3

| Campo | Valore |
|---|---|
| Id | `eprel-2726296` |
| Editore | Shelly Europe Ltd., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_2726296_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/2726296). Versione 1. |

### <a id="fonte-eprel-296918"></a>Scheda informativa del prodotto EPREL 296918 – nanoleaf NL45-0800WT240E27

| Campo | Valore |
|---|---|
| Id | `eprel-296918` |
| Editore | NANOLEAF EUROPE SAS, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_296918_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/296918). Versione 5. |

### <a id="fonte-eprel-387455"></a>Scheda informativa del prodotto EPREL 387455 – PHILIPS 9290020657

| Campo | Valore |
|---|---|
| Id | `eprel-387455` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_387455_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/387455). Versione 3. |

### <a id="fonte-eprel-400278"></a>Scheda informativa del prodotto EPREL 400278 – PHILIPS 9290024779

| Campo | Valore |
|---|---|
| Id | `eprel-400278` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_400278_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/400278). Versione 3. |

### <a id="fonte-eprel-429840"></a>Scheda informativa del prodotto EPREL 429840 – PHILIPS 9290030514

| Campo | Valore |
|---|---|
| Id | `eprel-429840` |
| Editore | Signify Netherlands B.V., tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_429840_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/429840). Versione 2. |

### <a id="fonte-eprel-942277"></a>Scheda informativa del prodotto EPREL 942277 – V-TAC 7433

| Campo | Valore |
|---|---|
| Id | `eprel-942277` |
| Editore | V-TAC Europe Ltd, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_942277_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/942277). Versione 2. |

### <a id="fonte-eprel-982252"></a>Scheda informativa del prodotto EPREL 982252 – MI MJDPL04YL

| Campo | Valore |
|---|---|
| Id | `eprel-982252` |
| Editore | Yeelight Germany GmbH, tramite la banca dati EPREL della Commissione europea |
| Link | <https://eprel.ec.europa.eu/fiches/lightsources/Fiche_982252_IT.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. Dati pubblicati dalla Commissione europea nella banca dati EPREL (Reg. UE 2017/1369); i documenti della Commissione sono in genere riutilizzabili citando la fonte (Decisione 2011/833/UE). |
| Dati usati | Flusso luminoso, potenza in modo acceso, temperatura di colore (o intervallo), CRI, dimensioni, attacco, dimmerabilità, sorgente connessa (smart), angolo del fascio per le lampade direzionali; alimentazione a tensione di rete («MLS», letta il 2026-12-29) |
| Voci che la usano | 1 |
| Note | Scheda del fornitore ai sensi del Reg. (UE) 2019/2015. Valori letti dall'API pubblica EPREL (eprel.ec.europa.eu/api/products/lightsources/982252). Versione 1. |

### <a id="fonte-philips-led-classic-a60-e27-806-929001243082"></a>Scheda tecnica Philips LED classic 60W A60 E27 WW FR ND 1CT/10 (12NC 929001243082)

| Campo | Valore |
|---|---|
| Id | `philips-led-classic-a60-e27-806-929001243082` |
| Editore | Signify (scheda ospitata da Proflamps) |
| Link | <https://www.proflamps.com/datasheets/929001243082.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Peso netto del pezzo («Net Weight (Piece) 0.040 kg»), usato come massa predefinita della lampadina nel controllo di stabilità |
| Voci che la usano | nessuna (per ora) |
| Note | Testo estratto dal PDF con pdftotext. Lampadina A60 E27 da 806 lm: una delle più comuni. Altre lampadine pesano diversamente (GU10, E14 e filamento sono più leggere, le A67 più pesanti): per questo il campo è modificabile nello step 1. |

### <a id="fonte-shelly-duo-bulb-e27-gen3-pagina"></a>Shelly Duo Bulb E27 Gen3

| Campo | Valore |
|---|---|
| Id | `shelly-duo-bulb-e27-gen3-pagina` |
| Editore | Shelly Europe |
| Link | <https://www.shelly.com/it/products/shelly-duo-bulb-e27-gen3> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2726276, da cui vengono i valori numerici. |

### <a id="fonte-ikea-solhetta-e27-806-4000k-pagina"></a>SOLHETTA lampadina LED E27 806 lumen, globo bianco opalino, 4000 K

| Campo | Valore |
|---|---|
| Id | `ikea-solhetta-e27-806-4000k-pagina` |
| Editore | IKEA Italia |
| Link | <https://www.ikea.com/it/it/p/solhetta-lampadina-a-led-e27-806-lumen-globo-bianco-opalino-10591511/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Nome commerciale, tipo di controllo della luce (colori, bianco regolabile, dimmer) e numero di registrazione EPREL |
| Voci che la usano | 1 |
| Note | La pagina rimanda alla scheda EPREL 2029501, da cui vengono i valori numerici. |

## Filamenti

### <a id="fonte-bambu-tds-petg-translucent"></a>Bambu Filament Technical Data Sheet V1.0 – PETG Translucent

| Campo | Valore |
|---|---|
| Id | `bambu-tds-petg-translucent` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s1/default/338c9cd853fd44d9b6ed354a49048e72/Bambu_PETG_Translucent_Technical_Data_Sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Tabella «Physical Properties»: densità 1,25 g/cm³ (ISO 1183), transizione vetrosa 70 °C (DSC, 10 °C/min), rammollimento Vicat 79 °C (ISO 306) |
| Voci che la usano | 8 |
| Note | PDF collegato come «Filament TDS» dalla pagina PETG Translucent dello store Bambu Lab EU (eu.store.bambulab.com), letto il 2026-11-03. Valori tipici dichiarati dal produttore. La scheda non riporta il TD (trasparenza). |

### <a id="fonte-bambu-tds-petg-basic"></a>Bambu Filament Technical Data Sheet V3.0 – PETG Basic

| Campo | Valore |
|---|---|
| Id | `bambu-tds-petg-basic` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s1/default/cb94589bf7994fdcbfa833badefae9cd/Bambu_PETG_Basic_Technical_Data_Sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Tabella «Physical Properties»: densità 1,25 g/cm³ (ISO 1183), transizione vetrosa 69 °C (DSC, 10 °C/min), rammollimento Vicat 69 °C (ISO 306) |
| Voci che la usano | 13 |
| Note | PDF collegato come «Filament TDS» dalla pagina PETG Basic dello store Bambu Lab EU (eu.store.bambulab.com), letto il 2026-11-03. Valori tipici dichiarati dal produttore. La scheda non riporta il TD (trasparenza). |

### <a id="fonte-bambu-tds-pla-basic"></a>Bambu Filament Technical Data Sheet V3.0 – PLA Basic

| Campo | Valore |
|---|---|
| Id | `bambu-tds-pla-basic` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s1/default/58b85d0f3db94878854a28fdb8a0006e/Bambu_PLA_Basic_Technical_Data_Sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Tabella «Physical Properties»: densità 1,24 g/cm³ (ISO 1183), transizione vetrosa 60 °C (DSC, 10 °C/min), rammollimento Vicat 57 °C (ISO 306) |
| Voci che la usano | 30 |
| Note | PDF collegato come «Filament TDS» dalla pagina PLA Basic dello store Bambu Lab EU (eu.store.bambulab.com), letto il 2026-11-03. Valori tipici dichiarati dal produttore. La scheda non riporta il TD (trasparenza). |

### <a id="fonte-bambu-tds-pla-matte"></a>Bambu Filament Technical Data Sheet V3.0 – PLA Matte

| Campo | Valore |
|---|---|
| Id | `bambu-tds-pla-matte` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/5b061f2feeac4ba88f355a33248bbda7/Bambu_PLA_Matte_Technical_Data_Sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Tabella «Physical Properties»: densità 1,31 g/cm³ (ISO 1183), transizione vetrosa 61 °C (DSC, 10 °C/min), rammollimento Vicat 63 °C (ISO 306) |
| Voci che la usano | 25 |
| Note | PDF collegato come «Filament TDS» dalla pagina PLA Matte dello store Bambu Lab EU (eu.store.bambulab.com), letto il 2026-11-03. Valori tipici dichiarati dal produttore. La scheda non riporta il TD (trasparenza). |

### <a id="fonte-bambu-tds-pla-translucent"></a>Bambu Filament Technical Data Sheet V3.0 – PLA Translucent

| Campo | Valore |
|---|---|
| Id | `bambu-tds-pla-translucent` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/729a8bf233e9474db25c8d5be1e64a00/Bambu_PLA_Translucent_Technical_Data_Sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Tabella «Physical Properties»: densità 1,22 g/cm³ (ISO 1183), transizione vetrosa 54 °C (DSC, 10 °C/min), rammollimento Vicat 61 °C (ISO 306) |
| Voci che la usano | 10 |
| Note | PDF collegato come «Filament TDS» dalla pagina PLA Translucent dello store Bambu Lab EU (eu.store.bambulab.com), letto il 2026-11-03. Valori tipici dichiarati dal produttore. La scheda non riporta il TD (trasparenza). |

### <a id="fonte-bambu-hex-petg-basic"></a>Bambu Lab Filament Hex Code Table – PETG Basic

| Campo | Valore |
|---|---|
| Id | `bambu-hex-petg-basic` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/7260019fb4b243ce9b1963d51fc24e83/PETG_Basic_Hex_Code_Table.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Nome e codice HEX dei 13 colori PETG Basic |
| Voci che la usano | 13 |
| Note | PDF collegato come «Hex Code» dalla pagina PETG Basic dello store Bambu Lab EU, letto il 2026-11-03. Il codice HEX è il colore di riferimento del produttore, non una misura della trasmissione. |

### <a id="fonte-bambu-hex-petg-translucent"></a>Bambu Lab Filament Hex Code Table – PETG Translucent

| Campo | Valore |
|---|---|
| Id | `bambu-hex-petg-translucent` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/5c46875459bc4a27986707f49560a961/PETG_Translucent_Hex_Code_Table.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Nome e codice HEX dei 8 colori PETG Translucent |
| Voci che la usano | 8 |
| Note | PDF collegato come «Hex Code» dalla pagina PETG Translucent dello store Bambu Lab EU, letto il 2026-11-03. Il codice HEX è il colore di riferimento del produttore, non una misura della trasmissione. |

### <a id="fonte-bambu-hex-pla-basic"></a>Bambu Lab Filament Hex Code Table – PLA Basic

| Campo | Valore |
|---|---|
| Id | `bambu-hex-pla-basic` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/1084369ef84345bbaa5d704a492954e0/Bambu_PLA_Basic_Hex_Code.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Nome e codice HEX dei 30 colori PLA Basic |
| Voci che la usano | 30 |
| Note | PDF collegato come «Hex Code» dalla pagina PLA Basic dello store Bambu Lab EU, letto il 2026-11-03. Il codice HEX è il colore di riferimento del produttore, non una misura della trasmissione. |

### <a id="fonte-bambu-hex-pla-matte"></a>Bambu Lab Filament Hex Code Table – PLA Matte

| Campo | Valore |
|---|---|
| Id | `bambu-hex-pla-matte` |
| Editore | Bambu Lab |
| Link | <https://cdn.shopify.com/s/files/1/0584/7236/6216/files/Bambu_PLA_Matte_Hex_Code.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Nome e codice HEX dei 25 colori PLA Matte |
| Voci che la usano | 25 |
| Note | PDF collegato come «Hex Code» dalla pagina PLA Matte dello store Bambu Lab EU, letto il 2026-11-03. Il codice HEX è il colore di riferimento del produttore, non una misura della trasmissione. |

### <a id="fonte-bambu-hex-pla-translucent"></a>Bambu Lab Filament Hex Code Table – PLA Translucent

| Campo | Valore |
|---|---|
| Id | `bambu-hex-pla-translucent` |
| Editore | Bambu Lab |
| Link | <https://store.bblcdn.com/s7/default/6ca923cd4e3242448324c63505e91dad/PLA_Translucent_Hex_Code_Table.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dallo store ufficiale Bambu Lab). |
| Dati usati | Nome e codice HEX dei 10 colori PLA Translucent |
| Voci che la usano | 10 |
| Note | PDF collegato come «Hex Code» dalla pagina PLA Translucent dello store Bambu Lab EU, letto il 2026-11-03. Il codice HEX è il colore di riferimento del produttore, non una misura della trasmissione. |

### <a id="fonte-elegoo-store-petg-translucent"></a>ELEGOO PETG Translucent – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `elegoo-store-petg-translucent` |
| Editore | ELEGOO |
| Link | <https://us.elegoo.com/products/petg-translucent> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PETG Translucent |
| Voci che la usano | 8 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (variabile «--option-color» delle etichette di colore). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 8 colori. Il produttore non pubblica il TD. |

### <a id="fonte-elegoo-store-pla-matte"></a>ELEGOO PLA Matte – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `elegoo-store-pla-matte` |
| Editore | ELEGOO |
| Link | <https://us.elegoo.com/products/pla-matte-filament-1-75mm-colored-1kg> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PLA Matte |
| Voci che la usano | 14 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (variabile «--option-color» delle etichette di colore). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 14 colori. Il produttore non pubblica il TD. |

### <a id="fonte-elegoo-store-pla-translucent"></a>ELEGOO PLA Translucent – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `elegoo-store-pla-translucent` |
| Editore | ELEGOO |
| Link | <https://us.elegoo.com/products/pla-translucent> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PLA Translucent |
| Voci che la usano | 9 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (variabile «--option-color» delle etichette di colore). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 9 colori. Il produttore non pubblica il TD. |

### <a id="fonte-elegooslicer-profili-filamenti"></a>ElegooSlicer – profili ufficiali dei filamenti Elegoo

| Campo | Valore |
|---|---|
| Id | `elegooslicer-profili-filamenti` |
| Editore | Elegoo (GitHub) |
| Link | <https://github.com/ELEGOO-3D/ElegooSlicer/tree/main/resources/profiles/Elegoo/filament> |
| Tipo | Documentazione del produttore |
| Affidabilità | media |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (repository AGPL-3.0: nessun file copiato). |
| Dati usati | Densità 1,25 g/cm³ (campo «filament_density») per Elegoo PLA Matte, PLA Translucent e PETG Translucent |
| Voci che la usano | 31 |
| Note | PLA Matte: valore scritto nel profilo «Elegoo PLA Matte @ECC». PLA Translucent e PETG Translucent: valore ereditato dai profili «Elegoo PLA @base» e «Elegoo PETG @base». È il numero con cui lo slicer del produttore calcola il peso, non una misura di laboratorio: Elegoo non pubblica una scheda tecnica di questi filamenti. |

### <a id="fonte-esun-store-petg"></a>eSUN PETG – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `esun-store-petg` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/petg-product> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi e HEX del selettore dei soli colori traslucidi e Clear della linea PETG |
| Voci che la usano | 10 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (configurazione «jsonSwatchConfig» della pagina Magento). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 10 colori. Il produttore non pubblica il TD. |

### <a id="fonte-esun-tds-petg"></a>eSUN PETG Technical Data Sheet (JUL.2025, Version 2.0)

| Campo | Valore |
|---|---|
| Id | `esun-tds-petg` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/media/esun/catalog/certification/product/PETG/eSUN_PETG_Filament_TDS_1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dal sito ufficiale eSun). |
| Dati usati | Densità 1,27 g/cm³ (GB/T 1033) |
| Voci che la usano | 10 |
| Note | PDF collegato dalla pagina PETG, letto il 2026-11-07. Transizione vetrosa «N/A»; distorsione termica 64 °C a 0,45 MPa (GB/T 1634), non usata. La pagina «PETG-Clear» non collega una TDS propria. |

### <a id="fonte-esun-store-petg-matte"></a>eSUN PETG-Matte – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `esun-store-petg-matte` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/petg-matte-product> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PETG-Matte |
| Voci che la usano | 16 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (configurazione «jsonSwatchConfig» della pagina Magento). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 16 colori. Il produttore non pubblica il TD. |

### <a id="fonte-esun-tds-petg-matte"></a>eSUN PETG-Matte Technical Data Sheet (JUL.2025, Version 1.0)

| Campo | Valore |
|---|---|
| Id | `esun-tds-petg-matte` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/media/esun/catalog/certification/product/PETG-Matte/PETG-Matte_TDS.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dal sito ufficiale eSun). |
| Dati usati | Densità 1,35 g/cm³ (GB/T 1033) |
| Voci che la usano | 16 |
| Note | PDF collegato dalla pagina prodotto, letto il 2026-11-07. Transizione vetrosa «N/A»; distorsione termica 71,1 °C a 0,45 MPa (GB/T 1634), non usata. |

### <a id="fonte-esun-store-pla-clear"></a>eSUN PLA-Clear – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `esun-store-pla-clear` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/pla-clear-product> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PLA-Clear |
| Voci che la usano | 10 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (configurazione «jsonSwatchConfig» della pagina Magento). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 10 colori. Il produttore non pubblica il TD. |

### <a id="fonte-esun-tds-pla-clear"></a>eSUN PLA-Clear Technical Data Sheet (Dec.2025, Version 2.0)

| Campo | Valore |
|---|---|
| Id | `esun-tds-pla-clear` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/media/esun/catalog/certification/product/PLA-Clear/PLA-Clear_TDS.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dal sito ufficiale eSun). |
| Dati usati | Densità 1,25 g/cm³ (GB/T 1033) |
| Voci che la usano | 10 |
| Note | PDF collegato dalla pagina prodotto, letto il 2026-11-07. Transizione vetrosa «N/A»; distorsione termica 56,1 °C a 0,45 MPa (GB/T 1634), non usata. |

### <a id="fonte-esun-store-pla-matte"></a>eSUN PLA-Matte – pagina prodotto

| Campo | Valore |
|---|---|
| Id | `esun-store-pla-matte` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/epla-matte-product> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (pagina dello store ufficiale del produttore). |
| Dati usati | Nomi dei colori e HEX del selettore della linea PLA-Matte |
| Voci che la usano | 18 |
| Note | Pagina letta nel browser integrato il 2026-11-07: l'HEX è il valore CSS del selettore delle varianti di colore (configurazione «jsonSwatchConfig» della pagina Magento). È un colore d'interfaccia del produttore, non una tabella «Hex Code» né una misura: può differire dal filamento reale. 18 colori. Il produttore non pubblica il TD. |

### <a id="fonte-esun-tds-pla-matte"></a>eSUN PLA-Matte Technical Data Sheet (JUN.2025, Version 1.0)

| Campo | Valore |
|---|---|
| Id | `esun-tds-pla-matte` |
| Editore | Shenzhen Esun Industrial Co., Ltd. (eSUN) |
| Link | <https://www.esun3d.com/media/esun/catalog/certification/product/PLA-Matte/PLA-Matte_TDS_2025.06.19_1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-07 |
| Licenza o termini | Da verificare – singoli valori citati (documento scaricabile dal sito ufficiale eSun). |
| Dati usati | Densità 1,329 g/cm³ (GB/T 1033) |
| Voci che la usano | 18 |
| Note | PDF collegato dalla pagina prodotto, letto il 2026-11-07. Transizione vetrosa «N/A»; temperatura di distorsione termica 51 °C a 0,45 MPa (GB/T 1634), non usata: non è né Tg né Vicat. |

### <a id="fonte-prusa-td-hueforge"></a>HueForge filament transparency values and HexCodes (Prusa Knowledge Base)

| Campo | Valore |
|---|---|
| Id | `prusa-td-hueforge` |
| Editore | Prusa Research a.s. |
| Link | <https://help.prusa3d.com/article/hueforge-filament-transparency-values-and-hexcodes_762314> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | La pagina non indica una licenza né condizioni d'uso specifiche per i dati (rimanda solo ai termini generali del sito): si usano singoli valori citando la fonte. |
| Dati usati | Valore TD (Transmission Distance di HueForge, scala da 0,1 a 100) e codice HEX dei filamenti Prusament |
| Voci che la usano | 101 |
| Note | Tabella di 101 filamenti Prusament (PLA, rPLA, PETG, PVB, ASA, PC, PA11, PP, TPU, Woodfill, PEI), riletta riga per riga il 2026-11-03 sulla pagina inglese. 23 righe hanno solo il codice HEX, senza TD; alcuni HEX sono scritti con 8 cifre (RGB + trasparenza) e si usano le prime 6. L'asterisco segna i colori «Inconsistent color». La pagina non dice come è stato misurato il TD. |

### <a id="fonte-polymaker-wiki-hueforge"></a>Hueforge Painting (Polymaker Wiki)

| Campo | Valore |
|---|---|
| Id | `polymaker-wiki-hueforge` |
| Editore | Polymaker |
| Link | <https://wiki.polymaker.com/the-basics/applications/hueforge-painting> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Definizione del TD («the thickness (in millimeters) at which light can penetrate a filament») e HEX + TD dei due colori Panchroma Matte con un valore numerico: Charcoal Black #2F2E30 TD 0,1; Army Brown #795A4D TD 0,1 |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-11-03. Le altre linee Panchroma (Silk, Translucent, Glow…) hanno solo indicazioni qualitative sul TD; le pagine dedicate della wiki rispondevano con errore 500. |

### <a id="fonte-polymaker-tds-panchroma"></a>Panchroma™ Product Data Sheet V2.1

| Campo | Valore |
|---|---|
| Id | `polymaker-tds-panchroma` |
| Editore | Polymaker |
| Link | <https://cdn.shopify.com/s/files/1/0548/7299/7945/files/TDS_PANCHROMA_V2.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati (valori tipici «for reference and comparison purposes only»). |
| Dati usati | Tabella dati, colonna Matte: densità 1,37 g/cm³ a 23 °C, rammollimento Vicat 62 °C (ISO 306) |
| Voci che la usano | 2 |
| Note | PDF collegato («Download TDS PDF») dalla pagina della wiki Polymaker «Technical Data Sheets › PLA › Panchroma™ PLA». La scheda non riporta la temperatura di transizione vetrosa. |

### <a id="fonte-prusament-tds-asa"></a>Technical datasheet – Prusament ASA by Prusa Polymers, versione 1.1 (16-02-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-asa` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/10/ASA_Prusament_TDS_2022_16_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,07 g/cm³ (ISO 1183) |
| Voci che la usano | 9 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pa11-cf"></a>Technical datasheet – Prusament PA11 Carbon Fiber by Prusa Polymers, versione 1.0 (29-06-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pa11-cf` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/08/TDS_PA11CFB.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,11 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pc-blend"></a>Technical datasheet – Prusament PC Blend by Prusa Polymers, versione 1.1 (16-02-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pc-blend` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/10/PCBlend_Prusament_TDS_2022_16_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,22 g/cm³ (metodo Prusa Polymers) |
| Voci che la usano | 5 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pc-blend-cf"></a>Technical datasheet – Prusament PC Blend Carbon Fiber by Prusa Polymers, versione 2.0-OY (19-04-2023)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pc-blend-cf` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2023/04/TDS_Prusament-PCCF_2023_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,22 g/cm³ (metodo Prusa Polymers) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pc-space-grade"></a>Technical datasheet – Prusament PC Space Grade Black by Prusa Polymers, versione 1.0 (24-09-2025)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pc-space-grade` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2025/09/e032493a-tds_pc_space_grade_en.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,21 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pei-1010"></a>Technical datasheet – Prusament PEI 1010 by Prusa Polymers, versione 1.0 (18-09-2024)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pei-1010` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2024/09/53ee8f5e-tds_prusament_pei-1010_en.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,27 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-petg"></a>Technical datasheet – Prusament PETG by Prusa Polymers, versione 1.1 (16-02-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-petg` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/10/PETG_Prusament_TDS_2021_10_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,27 g/cm³ (ISO 1183) |
| Voci che la usano | 23 |
| Note | Vale per la linea PETG. Non usata per PETG Recycled, V0 e per i PETG caricati. Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-petg-magnetite"></a>Technical datasheet – Prusament PETG Magnetite 40% by Prusa Polymers, versione 1.0 (11-12-2024)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-petg-magnetite` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2025/01/7cdc9586-technical-data-sheet-2.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,82 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-petg-recycled"></a>Technical datasheet – Prusament PETG Recycled by Prusa Polymers, versione 1.0 (14-03-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-petg-recycled` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/03/8_PETG_RECYCLED_Prusament_TDS_2022.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,27 g/cm³ (ISO 1183) |
| Voci che la usano | 2 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-petg-tungsten"></a>Technical datasheet – Prusament PETG Tungsten 75% by Prusa Polymers, versione 1.0 (15-03-2023)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-petg-tungsten` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2023/03/TDS_Prusament-PETG-Tungsten-75_EN-1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 4 g/cm³ (metodo Prusa Polymers) |
| Voci che la usano | 1 |
| Note | La scheda scrive «4», senza decimali. Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-petg-v0"></a>Technical datasheet – Prusament PETG V0 by Prusa Polymers, versione 1.0 (01-08-2023)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-petg-v0` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2023/07/PETG_V0_ENG.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,27 g/cm³ (ISO 1183) |
| Voci che la usano | 2 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pla"></a>Technical datasheet – Prusament PLA by Prusa Polymers, versione 1.1 (16-02-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pla` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/10/PLA_Prusament_TDS_2021_10_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,24 g/cm³ (ISO 1183) |
| Voci che la usano | 33 |
| Note | Il nome commerciale sulla scheda è «Prusament PLA/PLA (Blend)»: vale per le linee PLA e PLA Blend. Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pla-recycled"></a>Technical datasheet – Prusament PLA Recycled by Prusa Polymers, versione 1.0 (1-12-2021)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pla-recycled` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2021/12/7_PLA-Recycled_Prusament_TDS_2021_V4.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,24 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pp-cf"></a>Technical datasheet – Prusament PP Carbon Fiber by Prusa Polymers, versione 1.0 (15-11-2024)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pp-cf` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2025/01/b4ef2bf6-technical-data-sheet-1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 0,91 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pp-gf"></a>Technical datasheet – Prusament PP Glass Fiber by Prusa Polymers, versione 1.0 (15-11-2024)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pp-gf` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2025/07/512923fd-tds_pp_glass_fiber_en.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,12 g/cm³ (ISO 1183) |
| Voci che la usano | 1 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-pvb"></a>Technical datasheet – Prusament PVB by Prusa Polymers, versione 1.1 (16-02-2022)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-pvb` |
| Editore | Prusa Polymers a.s. |
| Link | <https://prusament.com/wp-content/uploads/2022/10/PVB_Prusament_TDS_2021_10_EN.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,10 g/cm³ (metodo Prusa Polymers) |
| Voci che la usano | 6 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-rpla"></a>Technical datasheet – Prusament rPLA Natural Pigments by Prusa Polymers, versione 1.0 (21-11-2023)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-rpla` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2023/11/0eaa8597-prusament-rpla-natural-pigments-technical-data-sheet.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,24 g/cm³ (ISO 1183) |
| Voci che la usano | 4 |
| Note | PDF collegato dalla pagina https://prusament.com/materials/prusament-rpla/. La scheda è della linea «rPLA Natural Pigments», ma alla voce colore cita solo «Algae»: il valore è usato per tutti e quattro i pigmenti della linea. Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-tpu-95a"></a>Technical datasheet – Prusament TPU 95A by Prusa Polymers, versione 1.0 (29-05-2025)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-tpu-95a` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2025/05/80316f6d-tds-prusament_tpu_95a_en-1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,25 g/cm³ (ISO 1183) |
| Voci che la usano | 2 |
| Note | Valore tipico dichiarato dal produttore. |

### <a id="fonte-prusament-tds-woodfill"></a>Technical datasheet – Prusament Woodfill by Prusa Polymers, versione 1.0 (24-07-2024)

| Campo | Valore |
|---|---|
| Id | `prusament-tds-woodfill` |
| Editore | Prusa Polymers a.s. |
| Link | <https://storage.googleapis.com/prusa3d-content-prod-14e8-wordpress-prusament-prod/2024/07/286c3bc0-tds_prusament_woodfill-linden-light_en.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2027-01-01 |
| Licenza o termini | Da verificare – singoli valori citati (la parte letta della scheda non indica condizioni d'uso). |
| Dati usati | Densità 1,16 g/cm³ (ISO 1183) |
| Voci che la usano | 3 |
| Note | Il nome del file cita «Linden Light», ma la scheda è intitolata «Prusament Woodfill»: il valore si usa per i tre colori della linea. Valore tipico dichiarato dal produttore. |

## Fisica e colore

### <a id="fonte-cie-s026-alpha-opic-dataset"></a>CIE alpha-opic action spectra (CIE S 026:2018, tabella 2) – dataset

| Campo | Valore |
|---|---|
| Id | `cie-s026-alpha-opic-dataset` |
| Editore | CIE – Commission Internationale de l’Éclairage, DOI 10.25039/CIE.DS.vqqhzp5a |
| Link | <https://cie.co.at/node/8083> |
| Tipo | Tabella ufficiale |
| Affidabilità | alta |
| Consultata il | 2026-12-13 |
| Licenza o termini | Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), dal campo «rightsList» dei metadati del dataset. Eccezione alle licenze ammesse (CONTRIBUTING.it.md, «Dipendenze e licenze») approvata il 2026-12-13: le righe copiate stanno in un file di dati a parte (src/physics/data/cie-s026-melanopica.json) che resta sotto CC BY-SA 4.0, con attribuzione alla CIE. |
| Dati usati | Funzione di azione melanopica s_mel(λ) (sesta colonna del file CSV https://files.cie.co.at/Publications-datasets/CIE_a-opic_action_spectra.csv), da 380 a 780 nm ogni 5 nm (81 valori) |
| Voci che la usano | 2 |
| Note | Colonne dai metadati: lambda, s_sc, s_mc, s_lc, s_rh, s_mel. Il CSV è a passo 1 nm: si usano le righe dei multipli di 5 nm, senza interpolare. Controllo: la riga di esempio dei metadati (499 nm, s_mel 9,72451E-01) coincide con il CSV; il massimo vale 1 a 490 nm. Nessun NaN nella colonna melanopica tra 380 e 780 nm. |

### <a id="fonte-cie-d65-dataset"></a>CIE standard illuminant D65 – dataset

| Campo | Valore |
|---|---|
| Id | `cie-d65-dataset` |
| Editore | CIE – Commission Internationale de l’Éclairage, DOI 10.25039/CIE.DS.hjfjmt59 |
| Link | <https://cie.co.at/datatable/cie-standard-illuminant-d65> |
| Tipo | Tabella ufficiale |
| Affidabilità | alta |
| Consultata il | 2026-12-13 |
| Licenza o termini | Creative Commons Attribution-ShareAlike 4.0 International (CC BY-SA 4.0), dal campo «rightsList» dei metadati. Stessa eccezione approvata dall’utente il 2026-12-13: righe in src/physics/data/cie-d65.json, che resta sotto CC BY-SA 4.0. |
| Dati usati | Distribuzione spettrale relativa di D65 (file https://files.cie.co.at/Publications-datasets/CIE_std_illum_D65.csv, passo 1 nm), righe da 380 a 780 nm ogni 5 nm (81 valori); riferimento del rapporto melanopico (melanopic DER) di CIE S 026 |
| Voci che la usano | 2 |
| Note | Normalizzazione 100 a 560 nm (riga «560,100»); la riga di esempio dei metadati (419 nm, 93,2372) coincide con il CSV. |

### <a id="fonte-nist-codata-2022-c2"></a>CODATA 2022 – second radiation constant c₂

| Campo | Valore |
|---|---|
| Id | `nist-codata-2022-c2` |
| Editore | NIST – National Institute of Standards and Technology |
| Link | <https://physics.nist.gov/cgi-bin/cuu/Value?c22ndrc> |
| Tipo | Tabella ufficiale |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Dato pubblico del governo degli Stati Uniti; la pagina non indica condizioni. |
| Dati usati | c₂ = 1,438 776 877… × 10⁻² m·K (esatta), per la legge di Planck del corpo nero |
| Voci che la usano | 1 |
| Note | Esatta dal 2019, perché ricavata da h, c e k, che nel SI sono fissati. |

### <a id="fonte-lampalux-stima-termica"></a>Controllo termico del paralume: modello e valori prudenti (stima interna di Lampalux)

| Campo | Valore |
|---|---|
| Id | `lampalux-stima-termica` |
| Editore | Lampalux (stima interna) |
| Link | <https://help.solidworks.com/2012/English/SolidWorks/cworks/Convection_Heat_Coefficient.htm> |
| Tipo | Stima interna |
| Affidabilità | bassa |
| Consultata il | 2026-11-03 |
| Licenza o termini | Stima interna. |
| Dati usati | Temperatura ambiente 25 °C; coefficiente di convezione 5 W/(m²·K) senza aerazione e 10 W/(m²·K) con aerazione; margine di 10 K sotto la Tg |
| Voci che la usano | 5 |
| Note | Metodo (docs/fisica.md, «Controllo termico»): tutta la potenza elettrica della lampadina diventa calore ed esce dal suo centro in modo uguale in tutte le direzioni; la parete a distanza r riceve q = P / (4π r²) e lo assorbe tutto. Senza aerazione l'aria dentro il paralume non si rinnova e a regime il calore esce solo dalla faccia esterna: T = T_amb + q / h (per una sfera chiusa è il bilancio esatto h·ΔT·4πr² = P). Con l'aerazione l'aria della stanza raffredda le due facce: T = T_amb + q / (2h). L'irraggiamento della parete è ignorato, quindi la temperatura è sovrastimata: il modello è prudente. Revisione R4 (2026-11-03): prima si usavano le due facce anche senza aerazione, che dimezzava la sovratemperatura dei paralumi chiusi. I coefficienti stanno nella parte bassa dell'intervallo 5–25 W/(m²·K) (fonte solidworks-coefficiente-convezione). 25 °C è la temperatura ambiente per cui di solito sono progettati gli apparecchi da interno (valore ta dei cataloghi secondo IEC/EN 60598, non letto sulla norma). Il margine di 10 K è una scelta di Lampalux. Compito 9.1c (kit LED piatti, 2026-12-15): se la scheda non dichiara la temperatura del disco (maxTempC), la si stima con gli stessi valori: tutta la potenza P diventa calore ed esce per convezione naturale dalla faccia che emette e dal bordo del disco, T = T_amb + P / (h · A) con A = π d²/4 + π d · spessore; il retro appoggiato all'inserto non disperde e l'irraggiamento è ignorato, quindi la stima è alta (12 W, Ø 125 × 30 mm con aerazione: circa 75 °C). Diffusore davanti a un kit LED piatto (2026-12-22): la faccia emette in modo lambertiano il flusso M = P / A del disco e sull'asse, a distanza z, arriva q = M · a² / (a² + z²) (a = raggio del disco), così la parete non risulta mai più calda della stima del disco. Il modello non è stato confrontato con misure. |

### <a id="fonte-solidworks-coefficiente-convezione"></a>Convection Heat Coefficient (SOLIDWORKS Design Help 2012)

| Campo | Valore |
|---|---|
| Id | `solidworks-coefficiente-convezione` |
| Editore | Dassault Systèmes |
| Link | <https://help.solidworks.com/2012/English/SolidWorks/cworks/Convection_Heat_Coefficient.htm> |
| Tipo | Documentazione del produttore |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Tabella dei valori tipici: aria in convezione naturale, h = 5–25 W/(m²·K) |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-03. Valori tipici da manuale, non misure su un paralume. La pagina Engineering ToolBox sullo stesso argomento dà un intervallo molto più largo (0,5–1000 W/(m²·K) per i gas), poco utile per scegliere un valore. |

### <a id="fonte-lampalux-stima-soglia-td"></a>Conversione TD → coefficiente di assorbimento: soglia del 10% (stima interna di Lampalux)

| Campo | Valore |
|---|---|
| Id | `lampalux-stima-soglia-td` |
| Editore | Lampalux (stima interna), con riferimento al modello di trasmissione di Kromacut (vycdev) |
| Link | <https://github.com/vycdev/Kromacut/blob/main/src/lib/effectiveOptics.ts> |
| Tipo | Stima interna |
| Affidabilità | bassa |
| Consultata il | 2026-11-03 |
| Licenza o termini | Stima interna. Kromacut è AGPL-3.0: consultato solo come riferimento, nessun codice copiato. |
| Dati usati | Soglia di trasmissione al TD: allo spessore TD passa il 10% della luce (assorbanza 1) |
| Voci che la usano | 1 |
| Note | Metodo: HueForge, Prusa e Polymaker definiscono il TD solo a parole (spessore oltre il quale la luce praticamente non passa più) e non pubblicano una soglia numerica. Si assume che allo spessore TD la trasmissione luminosa totale (riflessioni di Fresnel comprese) sia il 10%, come nel modello di Kromacut T = 10^−(t/HD) con esponente 1. Da qui α = ln((1 − R)² / 0,1) / TD (docs/fisica.md, «Dal TD al coefficiente di assorbimento»). La calibrazione dello step 4 (compito 4.4) sostituisce questa stima con un valore misurato. |

### <a id="fonte-mccamy-1992-cct"></a>Correlated color temperature as an explicit function of chromaticity coordinates

| Campo | Valore |
|---|---|
| Id | `mccamy-1992-cct` |
| Editore | C. S. McCamy – Color Research & Application 17(2), 142–144 (1992), DOI 10.1002/col.5080170211 |
| Link | <https://doi.org/10.1002/col.5080170211> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | Articolo a pagamento (Wiley): si usa solo la formula, citando la fonte. |
| Dati usati | Formula della CCT: n = (x − 0,3320)/(0,1858 − y), CCT = 449 n³ + 3525 n² + 6823,3 n + 5520,33; errore sotto 2 K tra 2856 e 6504 K |
| Voci che la usano | 1 |
| Note | L'articolo originale non era leggibile (accesso negato): coefficienti e precisione sono confermati da fonti secondarie (voce «Correlated color temperature» di Wikipedia, brevetto USPTO 10317284) e dal test che confronta la formula con il corpo nero calcolato. Esiste un erratum: DOI 10.1002/col.5080180222. |

### <a id="fonte-esposito-houser-2022-cct-melanopica"></a>Correlated color temperature is not a suitable proxy for the biological potency of light

| Campo | Valore |
|---|---|
| Id | `esposito-houser-2022-cct-melanopica` |
| Editore | T. Esposito, K. Houser – Scientific Reports 12: 20223 (2022), DOI 10.1038/s41598-022-21755-7 |
| Link | <https://pmc.ncbi.nlm.nih.gov/articles/PMC9684473/> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-12-13 |
| Licenza o termini | Articolo open access con licenza Creative Commons Attribution 4.0 International (CC BY 4.0). |
| Dati usati | Valore di controllo per il test: un corpo nero a 3500 K ha melanopic DER 0,62 (300 lx → melanopic EDI 186 lx) |
| Voci che la usano | nessuna (per ora) |
| Note | Valore con due decimali, nel testo (sezione di metodo). L’articolo non dice quale c₂ usa per il corpo nero: a 3500 K la differenza è trascurabile alla seconda cifra. |

### <a id="fonte-goebel-1967-sfera"></a>Generalized Integrating-Sphere Theory

| Campo | Valore |
|---|---|
| Id | `goebel-1967-sfera` |
| Editore | David G. Goebel – Applied Optics 6(1), 125–128 (1967), DOI 10.1364/AO.6.000125 |
| Link | <https://doi.org/10.1364/AO.6.000125> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | Articolo a pagamento (Optica Publishing Group): si usa solo il modello, citando la fonte. |
| Dati usati | Modello della sfera integratrice per la cavità del paralume: luce interna diffusa e uniforme, a ogni rimbalzo una frazione pari alla quota d'area delle aperture esce, il resto torna sulla parete (serie geometrica) |
| Voci che la usano | 1 |
| Note | Letto il riassunto sulla pagina dell'editore (2026-11-03): efficienza di una sfera integratrice con ipotesi di sfera perfetta e pareti perfettamente diffondenti. Che la probabilità di uscita a ogni rimbalzo sia la quota d'area delle porte viene dalla proprietà della sfera per cui il fattore di vista tra due elementi della superficie vale dA / A_sfera; il testo completo è a pagamento e non è stato letto. Per forme diverse dalla sfera (cilindri, coni) la quota d'area è un'approssimazione: limiti in docs/fisica.md. |

### <a id="fonte-tannous-2013-v-lambda"></a>Light production metrics of radiation sources

| Campo | Valore |
|---|---|
| Id | `tannous-2013-v-lambda` |
| Editore | C. Tannous – arXiv:1311.3504 (2013) |
| Link | <https://arxiv.org/abs/1311.3504> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | Licenza arXiv non esclusiva di distribuzione: si cita solo il contenuto, senza copiare il testo. |
| Dati usati | Uguaglianza tra la curva V(λ) della visione diurna e la funzione ȳ(λ) dell'osservatore CIE 1931 (appendice A) |
| Voci che la usano | 1 |
| Note | Preprint. La stessa uguaglianza è nella norma ISO/CIE 11664-1 (non consultata, a pagamento). |

### <a id="fonte-lumileds-luxeon-c-color-ds144"></a>LUXEON C Color Line – Product Datasheet DS144 (rev. 20250912)

| Campo | Valore |
|---|---|
| Id | `lumileds-luxeon-c-color-ds144` |
| Editore | Lumileds Holding B.V. |
| Link | <https://otmm.lumileds.com/adaptivemedia/f5fbe66cb9d857d62d895f92b8d6be3cc5919925> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | © 2025 Lumileds, tutti i diritti riservati, dati forniti «così come sono»: si citano singoli valori. |
| Dati usati | Intervalli di lunghezza d'onda (tabella 1a: rosso 624–634 nm, verde 520–540 nm dominanti; Royal Blue 440–460 nm di picco) e larghezza spettrale a metà altezza tipica (tabella 2a: 20, 30 e 20 nm) |
| Voci che la usano | 1 |
| Note | Scheda di LED di potenza colorati, non di una lampadina: serve come esempio di «primarie tipiche dei LED». Le lampadine RGB non dichiarano lo spettro. Si usa il centro dell'intervallo; per rosso e verde la dominante è usata come picco (differenza di pochi nm). Valori letti dal PDF dall'agente di ricerca. |

### <a id="fonte-kubelka-1948-josa"></a>New Contributions to the Optics of Intensely Light-Scattering Materials. Part I

| Campo | Valore |
|---|---|
| Id | `kubelka-1948-josa` |
| Editore | Paul Kubelka – Journal of the Optical Society of America 38(5), 448–457 (1948), DOI 10.1364/JOSA.38.000448 |
| Link | <https://doi.org/10.1364/JOSA.38.000448> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Articolo a pagamento (Optica Publishing Group): si usano solo le formule, citando la fonte. |
| Dati usati | Modello a due flussi di Kubelka-Munk per una lastra che assorbe e diffonde: trasmittanza T = b / (a·sinh bSX + b·cosh bSX) e riflettanza (con fondo nero) sinh bSX / (a·sinh bSX + b·cosh bSX), con le costanti secondarie a = (S + K)/S e b = √(a² − 1) e la riflettanza dello strato infinito R∞ = a − b, da cui K/S = (1 − R∞)²/(2R∞) |
| Voci che la usano | 1 |
| Note | Letto il riassunto sulla pagina dell'editore (2026-11-03): conferma la forma iperbolica della trasmittanza (sinh, cosh), la riflettanza (ctgh) e le costanti secondarie a, b con R∞; le formule nel riassunto sono immagini, la loro forma esplicita è quella standard del modello, confermata anche dalla voce «Kubelka–Munk theory» di Wikipedia inglese per la relazione K/S = (1 − R∞)²/(2R∞). Il testo completo è a pagamento e non è stato letto. Il test di tests/fisica.test.ts confronta il codice con le formule scritte in K e S. |

### <a id="fonte-refractiveindex-pla-bodurov"></a>Refractive index of (C3H4O2)n (Polylactic acid, PLA) – Bodurov et al. 2016

| Campo | Valore |
|---|---|
| Id | `refractiveindex-pla-bodurov` |
| Editore | refractiveindex.info (M. Polyanskiy); dati di I. Bodurov, I. Vlaeva, A. Viraneva, T. Yovcheva, S. Sainov, Nanoscience & Nanotechnology 16, 31–33 (2016) |
| Link | <https://refractiveindex.info/?shelf=organic&book=polylactic_acid&page=Mohamad> |
| Tipo | Database della community |
| Affidabilità | media |
| Consultata il | 2026-11-03 |
| Licenza o termini | Database refractiveindex.info rilasciato in CC0 1.0 (pubblico dominio), senza garanzia di accuratezza. |
| Dati usati | Formula di Sellmeier n² − 1 = 0,9809 λ²/(λ² − 0,2123719²) (λ in µm, 0,405–0,635 µm); a 589 nm dà n ≈ 1,459 |
| Voci che la usano | 1 |
| Note | Misura su un film di PDLA di 45 µm a circa 24 °C. I filamenti PLA commerciali hanno additivi e pigmenti: il valore vale come stima. Articolo originale non consultato. |

### <a id="fonte-refractiveindex-vetro-sodocalcico-rubin"></a>Refractive index of GLASS – Soda-lime glass, Clear (Rubin 1985)

| Campo | Valore |
|---|---|
| Id | `refractiveindex-vetro-sodocalcico-rubin` |
| Editore | refractiveindex.info (M. N. Polyanskiy); dati di M. Rubin, «Optical properties of soda lime silica glasses», Solar Energy Materials 12, 275–288 (1985) |
| Link | <https://refractiveindex.info/?shelf=3d&book=glass&page=soda-lime-clear> |
| Tipo | Database della community |
| Affidabilità | alta |
| Consultata il | 2026-11-05 |
| Licenza o termini | Database refractiveindex.info rilasciato in CC0 1.0 (pubblico dominio), senza garanzia di accuratezza. |
| Dati usati | Formula n = 1,5130 − 0,003169 λ² + 0,003962 λ⁻² (λ in µm, 0,31–4,6 µm) per il vetro da finestra sodocalcico chiaro; a 589 nm dà n ≈ 1,523 |
| Voci che la usano | 1 |
| Note | Il valore a 589 nm è calcolato da Lampalux con la formula mostrata dalla pagina (la pagina non mostra il numero). Con n = 1,523 la riflessione di Fresnel a incidenza normale è ((n − 1)/(n + 1))² ≈ 4,3% per faccia. Articolo originale non consultato. I vetri basso-emissivi dei doppi e tripli vetri hanno rivestimenti che cambiano la riflessione: non sono considerati. |

### <a id="fonte-lampalux-stima-diffusione-hex"></a>Riflettanza R∞ dei filamenti coprenti dal colore HEX (stima interna di Lampalux)

| Campo | Valore |
|---|---|
| Id | `lampalux-stima-diffusione-hex` |
| Editore | Lampalux (stima interna) |
| Link | <https://doi.org/10.1364/JOSA.38.000448> |
| Tipo | Stima interna |
| Affidabilità | bassa |
| Consultata il | 2026-12-15 |
| Licenza o termini | Stima interna. |
| Dati usati | R∞ per banda dei filamenti coprenti = canali lineari del colore HEX del produttore (stesse 8 bande di formaBandeDaHex), al massimo 0,999; R∞ = 0 per traslucidi e trasparenti |
| Voci che la usano | 1 |
| Note | Metodo (docs/fisica.md, «Parete del paralume»): il colore HEX di un filamento coprente è il colore di un pezzo spesso visto in riflessione, cioè la luce che il materiale rimanda indietro diffondendola: si usa come riflettanza dello strato infinito R∞ del modello di Kubelka-Munk (fonte kubelka-1948-josa). Il valore HEX è pensato per lo schermo (sRGB, bianco D65), non è una misura di riflettanza: è un'approssimazione. 0,999 è un limite numerico (con R∞ = 1 la formula non è definita), non un dato. Per traslucidi e trasparenti il colore HEX non descrive uno strato spesso in riflessione, quindi la diffusione non si modella (R∞ = 0, Beer-Lambert). Non confrontato con misure: la calibrazione dello step 4 misura α, non R∞. |

### <a id="fonte-bipm-candela-kcd"></a>SI base unit: candela (cd)

| Campo | Valore |
|---|---|
| Id | `bipm-candela-kcd` |
| Editore | BIPM – Bureau International des Poids et Mesures |
| Link | <https://www.bipm.org/en/si-base-units/candela> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | © BIPM, tutti i diritti riservati: si cita solo la costante. |
| Dati usati | Kcd = 683 lm/W, efficacia luminosa della radiazione monocromatica a 540 × 10¹² Hz (circa 555 nm), esatta per definizione |
| Voci che la usano | 1 |
| Note | Costante di definizione del SI. |

### <a id="fonte-wyman-2013-cmf-analitiche"></a>Simple Analytic Approximations to the CIE XYZ Color Matching Functions

| Campo | Valore |
|---|---|
| Id | `wyman-2013-cmf-analitiche` |
| Editore | Chris Wyman, Peter-Pike Sloan, Peter Shirley – Journal of Computer Graphics Techniques, vol. 2, n. 2, 2013, pp. 1–11 |
| Link | <https://jcgt.org/published/0002/02/01/> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | alta |
| Consultata il | 2026-11-03 |
| Licenza o termini | Articolo distribuito con licenza Creative Commons CC BY-ND 3.0. Si usano solo i coefficienti numerici della tabella 1 (fatti, non il testo), citando l'articolo; il codice di src/physics/osservatore.ts è scritto in casa. |
| Dati usati | Coefficienti dell'approssimazione «multi-lobe» (gaussiane a due pendenze) delle funzioni x̄, ȳ, z̄ dell'osservatore CIE 1931 2°: equazione 4 e tabella 1 |
| Voci che la usano | 2 |
| Note | Errore quadratico medio rispetto alle tabelle CIE a 1 nm: 3,1e-5 (x̄), 7,1e-6 (ȳ), 1,6e-5 (z̄), sotto la variabilità tra osservatori (tabella 2). Scelta al posto delle tabelle CIE: niente righe da ricopiare a mano e nessun dubbio sulla licenza dei file CIE, che non la indicano. |

### <a id="fonte-w3c-wcag22-luminanza-relativa"></a>Web Content Accessibility Guidelines (WCAG) 2.2 – glossario, «relative luminance»

| Campo | Valore |
|---|---|
| Id | `w3c-wcag22-luminanza-relativa` |
| Editore | World Wide Web Consortium (W3C) |
| Link | <https://www.w3.org/TR/WCAG22/#dfn-relative-luminance> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | W3C Document License (https://www.w3.org/copyright/document-license/): uso consentito citando la fonte. |
| Dati usati | Luminanza relativa di un colore sRGB: linearizzazione (soglia 0,04045, 12,92, 0,055, 1,055, esponente 2,4) e coefficienti 0,2126 R + 0,7152 G + 0,0722 B |
| Voci che la usano | nessuna (per ora) |
| Note | Raccomandazione W3C del 12 dicembre 2024. La formula viene dallo standard sRGB (IEC 61966-2-1), a pagamento. Usata in src/store/luce.ts per stimare quanti lumen restano con un colore saturo: le primarie dei LED reali sono diverse da quelle sRGB, quindi è una stima. |

## Sole e cielo

### <a id="fonte-energyplus-engref-cielo-cie"></a>EnergyPlus Engineering Reference 23.2 – Daylight Factor Calculation, «Sky Luminance Distributions»

| Campo | Valore |
|---|---|
| Id | `energyplus-engref-cielo-cie` |
| Editore | U.S. Department of Energy / Lawrence Berkeley National Laboratory (cita Moon e Spencer 1942, Kittler 1965, CIE 1973) |
| Link | <https://bigladdersoftware.com/epx/docs/23-2/engineering-reference/daylight-factor-calculation.html> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | EnergyPlus Open Source License v1.0 (documentazione); si usano solo le formule, citando la pagina. |
| Dati usati | Cielo coperto CIE: L = Lz·(1 + 2 sin φ)/3 (φ = altezza dell’elemento di cielo). Cielo sereno CIE: L = Lz·(0,91 + 10·e^(−3γ) + 0,45·cos²γ)·(1 − e^(−0,32/sin φ)) / [0,27385·(0,91 + 10·e^(−3(π/2 − φs)) + 0,45·sin²φs)], γ = angolo tra elemento di cielo e sole, φs = altezza del sole. Illuminamento orizzontale come integrale di L·sin φ·cos φ sull’emisfero; fattore di luce diurna come rapporto con l’illuminamento orizzontale esterno. |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06 (formule trascritte dal LaTeX della pagina). La norma originale (ISO 15469:2004/CIE S 011/E:2003) non è accessibile gratis. Il denominatore del cielo sereno coincide con F2 di Radiance gensky.c (fonte radiance-gensky-luminanza-zenit), che usa 0,274. |

### <a id="fonte-radiance-gensky-luminanza-zenit"></a>Radiance – src/gen/gensky.c (v 2.31, 2025-06-06)

| Campo | Valore |
|---|---|
| Id | `radiance-gensky-luminanza-zenit` |
| Editore | Lawrence Berkeley National Laboratory (G. Ward) |
| Link | <https://github.com/LBNL-ETA/Radiance/blob/master/src/gen/gensky.c> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-11-06 |
| Licenza o termini | The Radiance Software License, Version 2.0 (stile BSD); nessun codice copiato, si usano solo le formule. |
| Dati usati | Luminanza allo zenit: cielo coperto 8,6·sin γs + 0,123, cielo sereno (1,376·T − 1,81)·tan γs + 0,38 con torbidità predefinita T = 2,45 (valori poi moltiplicati per 1000/SKYEFFICACY, quindi in kcd/m²). Fattore di normalizzazione del cielo coperto 0,777778 (= 7/9) e polinomio normsc del cielo sereno {2,766521; 0,547665; −0,369832; 0,009237; 0,059229} in x = (γs − π/4)/(π/4), con E_orizzontale/Lz = normsc/F2: usati solo come controllo nei test. |
| Voci che la usano | 1 |
| Note | Codice sorgente letto da un agente di lettura web il 2026-11-06. Il file non cita l’origine dei coefficienti e non scrive l’unità: kcd/m² è dedotta dalla conversione 1000/SKYEFFICACY (lm/W) verso W/(sr·m²). Controllo di plausibilità: con il sole allo zenit il cielo coperto dà circa 21 000 lx sul piano orizzontale. Sotto l’orizzonte la luminanza si pone a zero (crepuscolo non modellato). |

## Stanza e livelli di luce

### <a id="fonte-kasten-young-1989-massa-aria"></a>Air mass (astronomy) – formula di Kasten e Young (1989)

| Campo | Valore |
|---|---|
| Id | `kasten-young-1989-massa-aria` |
| Editore | Wikipedia; F. Kasten, A. T. Young, «Revised optical air mass tables and approximation formula», Applied Optics 28(22), 4735–4738 (1989), DOI 10.1364/AO.28.004735 |
| Link | <https://en.wikipedia.org/wiki/Air_mass_(astronomy)> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Testo di Wikipedia in CC BY-SA; si usa solo la formula (un fatto), citando l’articolo originale. |
| Dati usati | Massa d’aria relativa X = 1 / (cos z + 0,50572 · (96,07995° − z)^(−1,6364)), z = angolo zenitale in gradi; circa 38 all’orizzonte |
| Voci che la usano | 1 |
| Note | Articolo originale non consultato: formula letta sulla pagina di Wikipedia che lo cita. Non considera la quota del luogo. |

### <a id="fonte-iesve-tabelle-riflettanze"></a>Appendix A - Tables: Typical Ceiling, Wall and Floor Reflectances (guida di IES VE 2021, Lighting Analysis)

| Campo | Valore |
|---|---|
| Id | `iesve-tabelle-riflettanze` |
| Editore | Integrated Environmental Solutions Limited (IES) |
| Link | <https://help.iesve.com/ve2021/appendix_a___tables.htm> |
| Tipo | Documentazione del produttore |
| Affidabilità | media |
| Consultata il | 2026-11-04 |
| Licenza o termini | Copyright © 2011-2021 Integrated Environmental Solutions Limited. All rights reserved: si citano singoli valori indicando la fonte, senza copiare le tabelle. |
| Dati usati | Riflettanze tipiche (%) di finiture di soffitti, pareti e pavimenti, per i preset di riflettanza dello step 5 (src/data/presets/riflettanze.json) |
| Voci che la usano | 23 |
| Note | Tabelle 1 (soffitti), 2 (pareti) e 3 (pavimenti), lette il 2026-11-04. È la documentazione di un software di calcolo illuminotecnico, non del produttore dei materiali, e la pagina non dice da dove vengono i valori. Sono valori indicativi: la riflettanza reale dipende dalla finitura e dal colore esatti, per questo le voci restano verified: false. Una seconda tabella (Decrolux, «Approximate reflectance values of typical building finishes») non si è potuta leggere (HTTP 403). |

### <a id="fonte-nurick-2014-illuminamento-sereno"></a>Clear sky solar illuminance using visual band irradiance

| Campo | Valore |
|---|---|
| Id | `nurick-2014-illuminamento-sereno` |
| Editore | A. Nurick – Journal of Energy in Southern Africa 25(3), 11–19 (agosto 2014) |
| Link | <https://www.scielo.org.za/pdf/jesa/v25n3/02.pdf> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | media |
| Consultata il | 2026-11-06 |
| Licenza o termini | Rivista ad accesso aperto (SciELO SA); licenza non letta nel PDF: si usano solo due numeri, citando l’articolo. |
| Dati usati | Coefficiente di estinzione costante per l’illuminamento diretto a 555 nm K0 = 0,2302 (massa d’aria 1, cielo sereno) e costante di illuminamento terrestre 136 700 lm/m² (che l’articolo attribuisce a Johnson, 1954) |
| Voci che la usano | 2 |
| Note | Modello di Beer-Lambert-Bouguer: illuminamento normale diretto E = 136 700 lx · e^(−0,2302·m). Con m = 1 dà circa 108 000 lx. La formula (10) dell’articolo è un’immagine nel PDF: la forma è ricavata dal testo che la accompagna. Atmosfera dei tropici (torbidità di Leckner β0 = 0,055): per città inquinate l’illuminamento vero è più basso. La distanza Terra-Sole (±3,4%) non è considerata, come nell’articolo. |

### <a id="fonte-glastroesch-eurofloat-dati"></a>Data table Float glass EUROFLOAT – Radiophysical data

| Campo | Valore |
|---|---|
| Id | `glastroesch-eurofloat-dati` |
| Editore | Glas Trösch |
| Link | <https://www.glastroesch.com/us/en/service/data-tables/float-glass> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Vetro float EUROFLOAT 4 mm: trasmissione luminosa 91%, riflessione luminosa 8% |
| Voci che la usano | 1 |
| Note | Valore nominale di tabella; la pagina non dice la norma (di solito EN 410, incidenza quasi normale). Lampalux ne ricava l’assorbimento di una lastra chiara (docs/fisica.md, «Sole»). I doppi e tripli vetri sono calcolati da questa lastra con Fresnel: nessun dato di vetrocamera letto, rivestimenti basso-emissivi non considerati. |

### <a id="fonte-dm-sanita-1975-requisiti-abitazioni"></a>Decreto del Ministero della Sanità 5 luglio 1975: requisiti igienico-sanitari dei locali d'abitazione (G.U. n. 190 del 18 luglio 1975)

| Campo | Valore |
|---|---|
| Id | `dm-sanita-1975-requisiti-abitazioni` |
| Editore | Ministero della Sanità (testo riportato da Bosetti & Gatti) |
| Link | <https://www.bosettiegatti.eu/info/norme/statali/1975_dm_05_07.htm> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-11-04 |
| Licenza o termini | Atto normativo pubblico; si citano solo i valori minimi. |
| Dati usati | Altezza minima dei locali (2,70 m; 2,40 m per corridoi e disimpegni), superficie minima delle camere da letto (9 m² per una persona, 14 m² per due) e del soggiorno (14 m²) |
| Voci che la usano | 4 |
| Note | Valori minimi di legge, non misure tipiche: servono solo come base della stima delle stanze predefinite (lampalux-stima-stanze-tipo). Il DL 69/2024 («Salva casa») ammette deroghe e i regolamenti comunali possono chiedere di più. Testo letto su una copia non ufficiale; il riferimento ufficiale è la Gazzetta Ufficiale. |

### <a id="fonte-sonel-en-12464-1-2021-illuminamento-cilindrico"></a>EN 12464-1:2021 – Key Lighting Requirements for Indoor Work Places

| Campo | Valore |
|---|---|
| Id | `sonel-en-12464-1-2021-illuminamento-cilindrico` |
| Editore | Adam Szczepanik – Sonel S.A. |
| Link | <https://sonel.pl/en/knowledge-centre/press-articles/illuminance-measurements/en-12464-12021-key-lighting-requirements-for-indoor-work-places> |
| Tipo | Documentazione del produttore |
| Affidabilità | bassa |
| Consultata il | 2026-12-13 |
| Licenza o termini | Da verificare – singoli valori citati («Copyright © 2016-2026 SONEL S.A.»). |
| Dati usati | Quote a cui la norma EN 12464-1:2021 calcola l’illuminamento cilindrico: 1,20 m e 1,60 m dal pavimento; 1,60 m usato come altezza degli occhi in piedi |
| Voci che la usano | 1 |
| Note | Riassunto della norma scritto da un produttore di strumenti, non la norma (a pagamento, non consultata). La pagina scrive «for a seated position» per entrambe le quote: la seconda è con ogni probabilità un refuso per «standing», ma non è confermato. Da sostituire con una fonte migliore se si trova. |

### <a id="fonte-edilizia-com-lux-in-casa"></a>Illuminotecnica: lumen, lux, calcolo, norme e progetto – tabella «Quanti lux servono in casa»

| Campo | Valore |
|---|---|
| Id | `edilizia-com-lux-in-casa` |
| Editore | Edilizia.com |
| Link | <https://www.edilizia.com/approfondimenti/illuminotecnica> |
| Tipo | Database della community |
| Affidabilità | media |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati (la pagina non indica una licenza). |
| Dati usati | Livelli indicativi di illuminamento in casa, con il piano di riferimento: lettura e scrittura 300–500 lx (libro o scrivania), soggiorno luce generale 100–200 lx (piano utile), cucina luce generale 200–300 lx (piano utile), ingresso e corridoio 100–150 lx (pavimento) |
| Voci che la usano | 5 |
| Note | Guida tecnica di un portale di settore (pubblicata il 06/03/2019, aggiornata il 19/08/2026), letta da un agente di lettura web il 2026-11-06. La pagina dice che per le abitazioni non c'è una tabella nazionale e che sono «intervalli progettuali orientativi, non minimi di legge»; cita la UNI EN 12464-1:2021 come norma dei luoghi di lavoro interni, non come origine della tabella. Lampalux usa la riga «Lettura e scrittura» sia per la lettura sia per la scrivania e il «piano utile» come piano di lavoro. Controllo: la scheda CCOHS «Lighting Ergonomics – Survey and Solutions» (ente pubblico canadese, basata sull'IESNA Lighting Handbook) dà 200–500 lx per la lettura di stampati di buona qualità, coerente. Non è una norma: valori indicativi, non sostituiscono la norma. |

### <a id="fonte-noaa-gml-posizione-sole"></a>NOAA Solar Position Calculator

| Campo | Valore |
|---|---|
| Id | `noaa-gml-posizione-sole` |
| Editore | NOAA Global Monitoring Laboratory (Stati Uniti) |
| Link | <https://gml.noaa.gov/grad/solcalc/azel.html> |
| Tipo | Tabella ufficiale |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Calcolatore di un ente pubblico statunitense; si citano solo i valori calcolati. |
| Dati usati | Altezza del sole a Roma (preset del calcolatore: 41°54′ N, 12°29′ E, UTC+1): 71,54° il 21 giugno 2026 alle 13:11 con ora legale (11:11 UTC, azimut 179,36°) e 24,69° il 21 dicembre 2026 alle 12:08 (11:08 UTC, azimut 179,96°) |
| Voci che la usano | nessuna (per ora) |
| Note | Valori di riferimento dei test (tests/sole.test.ts), letti nel browser integrato il 2026-11-06. Gli orari sono i mezzogiorni solari di Roma della fonte timeanddate-roma-mezzogiorno-solare. La pagina misura l’altezza in gradi sopra l’orizzonte e l’azimut in gradi dal nord in senso orario. |

### <a id="fonte-brown-2022-raccomandazioni-melanopiche"></a>Recommendations for daytime, evening, and nighttime indoor light exposure to best support physiology, sleep, and wakefulness in healthy adults

| Campo | Valore |
|---|---|
| Id | `brown-2022-raccomandazioni-melanopiche` |
| Editore | T. M. Brown, G. C. Brainard, C. Cajochen et al. – PLOS Biology 20(3): e3001571 (2022), DOI 10.1371/journal.pbio.3001571 |
| Link | <https://pmc.ncbi.nlm.nih.gov/articles/PMC8929548/> |
| Tipo | Pubblicazione scientifica |
| Affidabilità | alta |
| Consultata il | 2026-12-13 |
| Licenza o termini | Articolo open access con licenza Creative Commons Attribution (CC BY 4.0): si usano i valori numerici citando l’articolo. |
| Dati usati | Soglie di melanopic EDI misurato all’occhio sul piano verticale a circa 1,2 m (altezza degli occhi da seduti): almeno 250 lx di giorno; al massimo 10 lx la sera, da almeno 3 ore prima di andare a dormire; al massimo 1 lx nell’ambiente in cui si dorme |
| Voci che la usano | 2 |
| Note | Raccomandazioni per adulti sani, frutto di un consenso di esperti (workshop di Manchester); il melanopic EDI è la grandezza di CIE S 026. Non è un documento medico per i singoli casi. L’articolo non dà un’altezza per chi sta in piedi. |

### <a id="fonte-lampalux-stima-stanze-tipo"></a>Stanze predefinite dello step 5: misure, aperture e arredi (stima interna di Lampalux)

| Campo | Valore |
|---|---|
| Id | `lampalux-stima-stanze-tipo` |
| Editore | Lampalux (stima interna) |
| Link | <https://www.bosettiegatti.eu/info/norme/statali/1975_dm_05_07.htm> |
| Tipo | Stima interna |
| Affidabilità | bassa |
| Consultata il | 2026-11-04 |
| Licenza o termini | Stima interna. |
| Dati usati | Misure, aperture, arredi e posizione iniziale della lampada delle stanze predefinite (src/data/presets/stanze.json) |
| Voci che la usano | 4 |
| Note | Metodo: si parte dai minimi del DM 5 luglio 1975 (fonte dm-sanita-1975-requisiti-abitazioni) e si scelgono misure arrotondate al mezzo metro che li rispettano. Camera 3,5 × 4 m = 14 m² (minimo della camera per due persone), soggiorno 5 × 4 m = 20 m² (sopra i 14 m² minimi), studio 3 × 3 m = 9 m² (minimo di una stanza per una persona), tutti alti 2,70 m; corridoio 1,2 × 5 m alto 2,40 m (minimo per i corridoi). Finestre, porte e arredi usano le misure iniziali di creaApertura e creaArredo (src/render/stanza.ts) e sono messi dove di solito stanno (letto con la testata contro la parete, scrivania sotto la finestra, divano e tavolo nel soggiorno). Le superfici usano i preset di riflettanza (fonte iesve-tabelle-riflettanze). Non sono medie statistiche: sono un punto di partenza da modificare. |

### <a id="fonte-timeanddate-roma-mezzogiorno-solare"></a>Sunrise and sunset times in Rome, June 2026 / December 2026

| Campo | Valore |
|---|---|
| Id | `timeanddate-roma-mezzogiorno-solare` |
| Editore | Time and Date AS (timeanddate.com) |
| Link | <https://www.timeanddate.com/sun/italy/rome?month=6&year=2026> |
| Tipo | Database della community |
| Affidabilità | media |
| Consultata il | 2026-11-06 |
| Licenza o termini | Sito commerciale: si citano solo singoli orari. |
| Dati usati | Mezzogiorno solare di Roma: 13:11 il 21 giugno 2026 (ora legale), 12:08 il 21 dicembre 2026 (pagina con month=12); alba e tramonto 05:34–20:48 e 07:34–16:41 |
| Voci che la usano | nessuna (per ora) |
| Note | Letta nel browser integrato (la pagina rifiuta i download automatici). Serve solo a scegliere l’istante dei valori di noaa-gml-posizione-sole. |

## Portalampada, componenti e stampa

### <a id="fonte-xiaomi-mi-pb3-ultra-compact-panoramica"></a>10000mAh Mi Power Bank 3 Ultra Compact – Overview

| Campo | Valore |
|---|---|
| Id | `xiaomi-mi-pb3-ultra-compact-panoramica` |
| Editore | Xiaomi |
| Link | <https://www.mi.com/global/product/10000mah-mi-power-bank-3-ultra-compact/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-29 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Massa (circa 200 g), modalità per i piccoli consumi |
| Voci che la usano | 2 |

### <a id="fonte-xiaomi-mi-pb3-ultra-compact-specifiche"></a>10000mAh Mi Power Bank 3 Ultra Compact – Specs

| Campo | Valore |
|---|---|
| Id | `xiaomi-mi-pb3-ultra-compact-specifiche` |
| Editore | Xiaomi |
| Link | <https://www.mi.com/global/product/10000mah-mi-power-bank-3-ultra-compact/specs/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-29 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Misure, capacità nominale a 5 V, corrente in uscita |
| Voci che la usano | 1 |

### <a id="fonte-3mf-core-spec"></a>3MF Core Specification (versione 1.4.0)

| Campo | Valore |
|---|---|
| Id | `3mf-core-spec` |
| Editore | 3MF Consortium |
| Link | <https://github.com/3MFConsortium/spec_core/blob/master/3MF%20Core%20Specification.md> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Specifica pubblica del 3MF Consortium; licenza da verificare – citati solo nomi di elementi e attributi. |
| Dati usati | Struttura del pacchetto (ZIP, «/3D/3dModel.model», [Content_Types].xml, _rels/.rels), attributo unit (predefinito millimeter), object/mesh/components, build/item, basematerials/base con displaycolor, pid e pindex |
| Voci che la usano | 3 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Indice delle specifiche su https://3mf.io/specification/. Citati solo nomi di elementi e attributi. |

### <a id="fonte-3mf-materials-spec"></a>3MF Materials and Properties Extension (versione 1.2.1)

| Campo | Valore |
|---|---|
| Id | `3mf-materials-spec` |
| Editore | 3MF Consortium |
| Link | <https://github.com/3MFConsortium/spec_materials/blob/master/3MF%20Materials%20Extension.md> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Specifica pubblica del 3MF Consortium; licenza da verificare – citati solo nomi di elementi e attributi. |
| Dati usati | Namespace «http://schemas.microsoft.com/3dmanufacturing/material/2015/02», colorgroup/color (#RRGGBB), indice implicito da 0 usato da object e triangle |
| Voci che la usano | 3 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-bambu-wiki-a1-ams-hub"></a>A1 Series AMS Connection Guide

| Campo | Valore |
|---|---|
| Id | `bambu-wiki-a1-ams-hub` |
| Editore | Bambu Lab (Wiki) |
| Link | <https://wiki.bambulab.com/en/a1/manual/ams-connection-guide> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | AMS e AMS 2 Pro su A1 e A1 mini con l'AMS Hub per la serie A: «This AMS hub can connect up to four AMS units simultaneously»; «This guide uses the A1 mini as an example; the connection method for the A1 printer is identical» |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Serve il firmware 01.07.00.00 o successivo; l'AMS lite non si può usare insieme agli altri AMS. |

### <a id="fonte-anycubic-kobra-3-combo-pagina"></a>Anycubic Kobra 3 Combo 3D Printer

| Campo | Valore |
|---|---|
| Id | `anycubic-kobra-3-combo-pagina` |
| Editore | Anycubic |
| Link | <https://store.anycubic.com/products/kobra-3-combo> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Printing Volume 250*250*260mm³»; diametro dell'ugello di serie non indicato nella pagina. Multimateriale (compito 7.1a, 2026-11-06): «Supports 4- or 8-color Printing», «Up to 8-Color Printing» con l'ACE Pro; «Anycubic Slicer Next is built upon the open-source software Orca» |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-bambu-a1-mini-specifiche"></a>Bambu Lab A1 mini – Technical Specifications

| Campo | Valore |
|---|---|
| Id | `bambu-a1-mini-specifiche` |
| Editore | Bambu Lab |
| Link | <https://bambulab.com/en/a1-mini/tech-specs> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume: 180mm*180mm*180mm», «Nozzle Diameter (Included): 0.4 mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-bambu-a1-specifiche"></a>Bambu Lab A1 Technical Specification

| Campo | Valore |
|---|---|
| Id | `bambu-a1-specifiche` |
| Editore | Bambu Lab (PDF ospitato sul CDN dello store online) |
| Link | <https://cdn.shopify.com/s/files/1/0635/8247/0318/files/A1_Spec_EN_1.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa «256*256*256 mm» e ugello incluso «0.4 mm» |
| Voci che la usano | 1 |
| Note | Testo letto dal PDF (impaginazione a due colonne: valori ed etichette sono sfalsati, i due valori usati sono gli unici con quelle unità). La pagina prodotto dello store Bambu Lab non era leggibile in automatico (HTTP 402). Stessi valori della stampante di riferimento in CONTRIBUTING.it.md. |

### <a id="fonte-bambu-store-ams-2-pro"></a>Bambu Lab AMS 2 Pro – Automatic Material System

| Campo | Valore |
|---|---|
| Id | `bambu-store-ams-2-pro` |
| Editore | Bambu Lab (EU Store) |
| Link | <https://eu.store.bambulab.com/en/products/ams-2-pro> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Collegamento in serie: «Serially connect up to 4 AMS 2 Pro & 8 AMS HT units, total of 24 filaments»; «compatible with all Bambu Lab products» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Con soli AMS 2 Pro: 4 unità × 4 slot = 16 filamenti (gli 8 restanti sono degli AMS HT, a uno slot). |

### <a id="fonte-bambu-store-ams-lite"></a>Bambu Lab AMS lite – Automatic Material System

| Campo | Valore |
|---|---|
| Id | `bambu-store-ams-lite` |
| Editore | Bambu Lab (EU Store) |
| Link | <https://eu.store.bambulab.com/en/products/ams-lite> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Filamenti massimi dell'AMS lite: «The A1&A2 series printers can only be connected to one AMS lite, so it can only support 4-color printing at most» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Testo della scheda «Description» (compatibilità «A1&A2 Series»). |

### <a id="fonte-bambu-p2s-specifiche"></a>Bambu Lab P2S – Technical Specifications

| Campo | Valore |
|---|---|
| Id | `bambu-p2s-specifiche` |
| Editore | Bambu Lab |
| Link | <https://bambulab.com/en/p2s/specs> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume (W*D*H) 256mm*256mm*256mm», «Nozzle Diameter 0.4 mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-bambustudio-3mf-sorgente"></a>BambuStudio – src/libslic3r/Format/bbs_3mf.cpp

| Campo | Valore |
|---|---|
| Id | `bambustudio-3mf-sorgente` |
| Editore | Bambu Lab (GitHub) |
| Link | <https://github.com/bambulab/BambuStudio/blob/master/src/libslic3r/Format/bbs_3mf.cpp> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | AGPL-3.0 (solo lettura, nessun codice copiato). |
| Dati usati | Stessi nomi di file del formato OrcaSlicer: 3D/3dmodel.model, Metadata/model_settings.config, Metadata/project_settings.config, Metadata/custom_gcode_per_layer.xml, metadata key/value |
| Voci che la usano | 1 |
| Note | Codice sotto AGPL-3.0: consultato in sola lettura per i nomi di file, elementi e chiavi del formato; nessuna riga copiata o adattata. Letto da un agente di lettura web il 2026-11-06 (solo le costanti). |

### <a id="fonte-elegoo-canvas-pagina"></a>CANVAS for Centauri Carbon

| Campo | Valore |
|---|---|
| Id | `elegoo-canvas-pagina` |
| Editore | Elegoo (store EU) |
| Link | <https://www.elegoo.com/products/canvas-for-centauri-carbon> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Specifiche (pagina in italiano): «FUNZIONALITÀ MULTICOLORE Supporta fino a 4 colori»; «Nota: Compatibile solo con Centauri Carbon.» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). L'indirizzo reindirizza alla pagina italiana dello store EU. Esiste anche una versione per Centauri Carbon 2 (stampante non nell'elenco). |

### <a id="fonte-vitrite-catalogo-8"></a>Caps, Culots, Sockel – Catalogue No. 8 (IEC lamp cap designation system)

| Campo | Valore |
|---|---|
| Id | `vitrite-catalogo-8` |
| Editore | De Vitrite Fabriek (The Vitrite Works) B.V., gruppo Philips – copia su lamptech.co.uk |
| Link | <https://www.lamptech.co.uk/Documents/Components/Philips%20-%20Lamp%20Components%20-%20Vitrite%20Caps%20-%20197x.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Lunghezza complessiva degli attacchi delle lampadine: E27/27 = 27 mm, E14/25x17 = 25 mm |
| Voci che la usano | 2 |
| Note | Catalogo degli anni Settanta. Il numero dopo la barra è la lunghezza complessiva approssimativa. Lampalux la usa come profondità di innesto nel portalampada: è un'approssimazione di qualche millimetro. |

### <a id="fonte-prusa-help-color-change"></a>Color change

| Campo | Valore |
|---|---|
| Id | `prusa-help-color-change` |
| Editore | Prusa Research a.s. (Prusa Knowledge Base) |
| Link | <https://help.prusa3d.com/article/color-change_1687> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Funzione di cambio colore a quota (pausa M600) di PrusaSlicer |
| Voci che la usano | 2 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Letto solo il titolo e il collegamento. |

### <a id="fonte-bambu-wiki-ams-stampanti"></a>Connection Guide for Multiple AMS Units with Different Printer Models

| Campo | Valore |
|---|---|
| Id | `bambu-wiki-ams-stampanti` |
| Editore | Bambu Lab (Wiki) |
| Link | <https://wiki.bambulab.com/en/ams/manual/multi-model-AMS-compatibility-guide> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Compatibilità e numero massimo di unità: «The AMS lite is only compatible with A series printers. Each A series printer supports only one AMS lite»; A1 Series «Supports up to 4 AMS units (AMS, AMS 2 Pro, or AMS HT)»; P2S «supports up to 4 AMS 2 Pro and 4 AMS HT units»; H2 «4×4 + 8×1 + 1 (external spool)» (4 slot per AMS 2 Pro) |
| Voci che la usano | 3 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Le pagine dello store e del wiki rispondono HTTP 402 alla lettura automatica. |

### <a id="fonte-prusa-indx-kit-categoria"></a>CORE One INDX Conversion Kits

| Campo | Valore |
|---|---|
| Id | `prusa-indx-kit-categoria` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/category/core-one-indx-conversion-kits/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Stampanti per cui esiste il kit INDX: «INDX 8-Tool Conversion Kit for CORE One+ (Gen2)», «INDX 8-Tool Conversion Kit for CORE One L+» (e le versioni a 4 utensili) |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Le pagine dei kit dicono «New orders are estimated to ship after» (spedizione futura). |

### <a id="fonte-creality-cfs-pagina"></a>Creality CFS: 16-Color Filament System with Auto Switch & Relay

| Campo | Valore |
|---|---|
| Id | `creality-cfs-pagina` |
| Editore | Creality (store ufficiale) |
| Link | <https://store.creality.com/products/cfs-creality-filament-system> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Compatibilità: «CFS is currently compatible with the K2 Series and Creality Hi»; 16 colori (titolo della pagina) |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). Le pagine del sito principale creality.com sulla CFS rispondono 404 alla lettura automatica. |

### <a id="fonte-creality-print-readme"></a>CrealityPrint (README del repository)

| Campo | Valore |
|---|---|
| Id | `creality-print-readme` |
| Editore | Creality (GitHub) |
| Link | <https://github.com/CrealityOfficial/CrealityPrint> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Famiglia del formato 3MF: «Creality Print is originally forked from Orca Slicer by SoftFever» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Licenza del repository AGPL-3.0: letto solo il README. |

### <a id="fonte-engineeringtoolbox-densita-terra-sabbia"></a>Dirt and Mud – Densities

| Campo | Valore |
|---|---|
| Id | `engineeringtoolbox-densita-terra-sabbia` |
| Editore | The Engineering ToolBox |
| Link | <https://www.engineeringtoolbox.com/dirt-mud-densities-d_1727.html> |
| Tipo | Database della community |
| Affidabilità | media |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Densità della sabbia asciutta: 1555 kg/m³ (riga «Sand, dry»), per i grammi di sabbia della zavorra |
| Voci che la usano | nessuna (per ora) |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Un solo valore, senza dire se sciolta o compattata. Controllo: il manuale USACE EM 1110-2-1100 (valori da Terzaghi e Peck) dà 1430–1750 kg/m³ per la sabbia uniforme sciolta–densa, coerente (pagina non leggibile dal programma: certificato del sito non valido). Con una sabbia diversa la capacità della cavità cambia di circa il 10%. |

### <a id="fonte-elegoo-centauri-carbon-pagina"></a>Elegoo Centauri Carbon

| Campo | Valore |
|---|---|
| Id | `elegoo-centauri-carbon-pagina` |
| Editore | Elegoo |
| Link | <https://us.elegoo.com/pages/elegoo-centauri-carbon> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume 256 × 256 × 256 mm»; diametro dell'ugello di serie non indicato nella pagina |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-elegoo-neptune-4-pro-pagina"></a>ELEGOO Neptune 4 Pro FDM 3D Printer

| Campo | Valore |
|---|---|
| Id | `elegoo-neptune-4-pro-pagina` |
| Editore | Elegoo |
| Link | <https://eu.elegoo.com/en-it/products/elegoo-neptune-4-pro-fdm-3d-printer> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «BUILD VOLUME 225 × 225 × 265 mm», «NOZZLE DIAMETER 0.4 mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-elegooslicer-readme"></a>ElegooSlicer (README del repository)

| Campo | Valore |
|---|---|
| Id | `elegooslicer-readme` |
| Editore | Elegoo (GitHub) |
| Link | <https://github.com/ELEGOO-3D/ElegooSlicer> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Famiglia del formato 3MF: «ElegooSlicer is based on Orca Slicer by SoftFever.» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Licenza del repository AGPL-3.0: letto solo il README. La pagina della Centauri Carbon non nomina lo slicer. |

### <a id="fonte-flashforge-ad5x-pagina"></a>Flashforge AD5X – Multicolor 3D Printer

| Campo | Valore |
|---|---|
| Id | `flashforge-ad5x-pagina` |
| Editore | Flashforge |
| Link | <https://www.flashforge.com/products/flashforge-ad5x-multicolor-3d-printer> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | IFS integrato: «AD5X includes the Intelligent Filament System (IFS) as a standard feature»; «Print in 4 colors»; «Build Volume 220x220x220mm»; «Nozzle Diameter 0.4mm (default)»; «Compatible Slicing Software Orca-Flashforge, Orca Slicer» |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). |

### <a id="fonte-iec-60399"></a>IEC 60399:2004 – Barrel thread for lampholders with shade holder ring

| Campo | Valore |
|---|---|
| Id | `iec-60399` |
| Editore | International Electrotechnical Commission (scheda di riferimento su GlobalSpec) |
| Link | <https://reference.globalspec.com/standard/3888382/iec-60399-2004> |
| Tipo | Norma o standard |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Norma a pagamento: si cita solo il riferimento, senza copiarne le tabelle. |
| Dati usati | Campo di applicazione: filettature a barilotto per portalampade E14 ed E27 con ghiera reggiparalume |
| Voci che la usano | 3 |
| Note | Usata solo per collegare i filetti 28×2 (E14) e 40×2,5 (E27) letti nelle schede dei produttori. |

### <a id="fonte-prusa-indx-8-core-one-l-plus"></a>INDX 8-Tool Conversion Kit for CORE One L+

| Campo | Valore |
|---|---|
| Id | `prusa-indx-8-core-one-l-plus` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/indx-8-tool-conversion-kit-for-core-one-2/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Numero massimo di utensili: «Up to 8 Tools», «up to eight independent toolheads»; ugello «Built-in 0.4mm nozzle»; slicer «use PrusaSlicer» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. INDX cambia l'utensile (ugello passivo) invece di spurgare il filamento. |

### <a id="fonte-bambu-wiki-intro-ams"></a>Introduction to AMS

| Campo | Valore |
|---|---|
| Id | `bambu-wiki-intro-ams` |
| Editore | Bambu Lab (Wiki) |
| Link | <https://wiki.bambulab.com/en/x1/manual/intro-ams> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | AMS (prima generazione): «The AMS has 4 filament slots»; con l'AMS Hub «connect four AMS units, which in turn can supply 16 different filament spools»; slicer «Bambu Studio» |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-11-06 (testo caricato dalla pagina). |

### <a id="fonte-varta-energy-10000-istruzioni"></a>Istruzioni del VARTA Power Bank Energy 10000

| Campo | Valore |
|---|---|
| Id | `varta-energy-10000-istruzioni` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/fileadmin/prisma/documents/7175-57976_524308_a770978727e51a4385f4de6c27a45e65895b4898.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Corrente in uscita a 5 V di ogni presa e potenza massima |
| Voci che la usano | 1 |

### <a id="fonte-varta-energy-15000-istruzioni"></a>Istruzioni del VARTA Power Bank Energy 15000

| Campo | Valore |
|---|---|
| Id | `varta-energy-15000-istruzioni` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/fileadmin/prisma/documents/7175-57977_524308_50399db12c3028c9dc7a506eb5d600475342594c.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Corrente in uscita a 5 V di ogni presa e potenza massima |
| Voci che la usano | 1 |

### <a id="fonte-varta-energy-5000-istruzioni"></a>Istruzioni del VARTA Power Bank Energy 5000

| Campo | Valore |
|---|---|
| Id | `varta-energy-5000-istruzioni` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/fileadmin/prisma/documents/7175-57975_524308_cd53e1bbf46452402bd2df0dfbd9a88a2353d5cc.pdf> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Corrente in uscita a 5 V di ogni presa e potenza massima |
| Voci che la usano | 1 |

### <a id="fonte-creality-k1c-pagina"></a>K1C Carbon Fiber 3D Printer

| Campo | Valore |
|---|---|
| Id | `creality-k1c-pagina` |
| Editore | Creality |
| Link | <https://www.creality.com/products/k1c-carbon-3d-printer> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume：220*220*250mm», «Nozzle Diameter：0.4mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-creality-k2-plus-pagina"></a>K2 Plus Combo 3D Printer

| Campo | Valore |
|---|---|
| Id | `creality-k2-plus-pagina` |
| Editore | Creality |
| Link | <https://www.creality.com/products/creality-k2-plus-cfs-combo> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «350 × 350 × 350 mm build volume», «Nozzle Diameter 0.4 mm». Multimateriale (compito 7.1a, 2026-11-06): «Number of CFS Extensions ≤ 4», «CFSx4 delivering up to 16 colors», «Slicing Software Creality Print 5.0 or newer versions» |
| Voci che la usano | 2 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-vossloh-schwabe-portalampade-e27"></a>Lampholders for General-service Incandescent Lamps – E27 Thermoplastic Lampholders, One-piece (catalogo, pagina 184)

| Campo | Valore |
|---|---|
| Id | `vossloh-schwabe-portalampade-e27` |
| Editore | Vossloh-Schwabe (pagina di catalogo distribuita da Sonepar) |
| Link | <https://res.cloudinary.com/sonepar-fr/raw/upload/s--05GAZsFa--/v1/documents/1106/0184.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Filettatura esterna della camicia dei portalampade E27 per ghiera: «External thread 40x2.5 IEC 60399» |
| Voci che la usano | 1 |
| Note | Il produttore non è scritto nel PDF: i codici (Type 64501, Ref. No. 108965) corrispondono a Vossloh-Schwabe secondo i rivenditori. Il valore 40×2,5 coincide con la norma IEC 60399. |

### <a id="fonte-vossloh-schwabe-portalampade-g9"></a>Lampholders for Halogen Incandescent Lamps – G9 lampholders and cover caps (catalogo, pagina 168)

| Campo | Valore |
|---|---|
| Id | `vossloh-schwabe-portalampade-g9` |
| Editore | Vossloh-Schwabe (pagina di catalogo distribuita da Sonepar) |
| Link | <https://res.cloudinary.com/sonepar-fr/raw/upload/s--ZA-wMA6U--/v1/documents/1106/0168.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Cappucci per portalampade G9 con «External thread 28x2 IEC 60399» e raccordo «female nipple: M10x1» |
| Voci che la usano | 3 |
| Note | Stessa serie di catalogo della pagina 184. Il filetto 28×2 della norma IEC 60399 è quello delle ghiere E14: la norma copre solo E14 ed E27. |

### <a id="fonte-prusa-help-altezza-strato"></a>Layers and perimeters

| Campo | Valore |
|---|---|
| Id | `prusa-help-altezza-strato` |
| Editore | Prusa Research a.s. (Prusa Knowledge Base) |
| Link | <https://help.prusa3d.com/article/layers-and-perimeters_1748> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-22 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Altezza dello strato piccola per avere più dettaglio in verticale: 0,10 mm, con tempi di stampa più lunghi; sotto 0,10 mm il miglioramento è piccolo e la pagina lo sconsiglia |
| Voci che la usano | nessuna (per ora) |
| Note | Pagina letta il 2026-12-22. Consiglio generale, non scritto per i rilievi sul fianco: Lampalux lo applica alle texture sottili perché l'altezza dello strato decide il dettaglio in verticale. |

### <a id="fonte-prusa-help-mmu3-compatibilita"></a>MMU3 compatibility

| Campo | Valore |
|---|---|
| Id | `prusa-help-mmu3-compatibilita` |
| Editore | Prusa Research a.s. (Prusa Knowledge Base) |
| Link | <https://help.prusa3d.com/article/mmu3-compatibility_470808> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Stampanti compatibili con l'MMU3: «Prusa CORE One/+» («✔ Compatible»), «Original Prusa MK3.9/S & MK4/S» («✔ Compatible»); «Prusa CORE One L» solo «Compatible as a Community mod» (esclusa) |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-nexans-h03vv-f-2x075"></a>Nexans (La Triveneta Cavi) – H03VV-F 2 x 0.75, rif. 018065107

| Campo | Valore |
|---|---|
| Id | `nexans-h03vv-f-2x075` |
| Editore | Nexans / La Triveneta Cavi |
| Link | <https://latrivenetacavi.nexans.com/en/products/residential-and-commercial/residential-commercial-Eca-class/H03VV-F38484.html> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Peso approssimato del cavo H03VV-F 2 × 0,75 mm²: 40 kg/km (diametro esterno massimo 6,3 mm) |
| Voci che la usano | nessuna (per ora) |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Altri produttori dichiarano fino a circa 49 kg/km per lo stesso cavo (guaina più spessa): la differenza sposta il baricentro di una lampada di pochi decimi di millimetro. |

### <a id="fonte-orca-flashforge-readme"></a>Orca-Flashforge (README del repository)

| Campo | Valore |
|---|---|
| Id | `orca-flashforge-readme` |
| Editore | Flashforge (GitHub) |
| Link | <https://github.com/FlashForge/Orca-Flashforge> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Famiglia del formato 3MF: «Orca-Flashforge is based on Orca Slicer by SoftFever.» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Licenza del repository AGPL-3.0: letto solo il README. |

### <a id="fonte-orcaslicer-3mf-sorgente"></a>OrcaSlicer – src/libslic3r/Format/bbs_3mf.cpp e PrintConfig.cpp

| Campo | Valore |
|---|---|
| Id | `orcaslicer-3mf-sorgente` |
| Editore | OrcaSlicer (GitHub) |
| Link | <https://github.com/OrcaSlicer/OrcaSlicer/blob/main/src/libslic3r/Format/bbs_3mf.cpp> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | AGPL-3.0 (solo lettura, nessun codice copiato). |
| Dati usati | Formato di progetto 3MF della famiglia Bambu Studio/OrcaSlicer: Metadata/model_settings.config (object/part con metadata key/value, «extruder»), Metadata/project_settings.config (JSON: layer_height, spiral_mode, bottom_shell_layers, top_shell_layers, wall_loops, filament_colour), Metadata/custom_gcode_per_layer.xml (custom_gcodes_per_layer/plate/layer con top_z, type, extruder, color) |
| Voci che la usano | 2 |
| Note | Codice sotto AGPL-3.0: consultato in sola lettura per i nomi di file, elementi e chiavi del formato; nessuna riga copiata o adattata. Ramo main consultato il 2026-11-06. Non esiste una documentazione pubblica del formato: il codice è l'unico riferimento. |

### <a id="fonte-prusa-mk4s-pagina"></a>Original Prusa MK4S 3D Printer kit

| Campo | Valore |
|---|---|
| Id | `prusa-mk4s-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/original-prusa-mk4s-3d-printer-kit/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume 250 x 210 x 220 mm», ugello «Nozzle brass CHT - 0.4 mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-prusa-mmu3-pagina"></a>Original Prusa MMU3 for CORE One and CORE One+

| Campo | Valore |
|---|---|
| Id | `prusa-mmu3-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/original-prusa-mmu3> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Numero di filamenti: «printing with up to five filaments at the same time»; slicer: «multicolored one in PrusaSlicer» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-bambu-wiki-overhang"></a>Overhang (Bambu Lab Wiki, Print quality)

| Campo | Valore |
|---|---|
| Id | `bambu-wiki-overhang` |
| Editore | Bambu Lab |
| Link | <https://wiki.bambulab.com/en/filament-acc/filament/print-quality/overhang> |
| Tipo | Documentazione del produttore |
| Affidabilità | media |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Angolo di sbalzo oltre il quale si consigliano i supporti: 45°, misurato tra la superficie inclinata e la verticale al piano di stampa |
| Voci che la usano | 1 |
| Note | La pagina non si è potuta leggere in automatico (HTTP 402): il valore viene dall'estratto mostrato dal motore di ricerca («when the overhang tilt angle is greater than 45°, it is recommended to add supports»). Lo stesso limite è richiesto da docs/SPECIFICA.md. Da ricontrollare aprendo la pagina nel browser. |

### <a id="fonte-prusa-core-one-l-plus-pagina"></a>Prusa CORE One L+

| Campo | Valore |
|---|---|
| Id | `prusa-core-one-l-plus-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/prusa-core-one-l-2/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume 300 × 300 × 330 mm (29.7 Liters)», «0.4mm High‑Flow Nozzle (Installed)» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-prusa-core-one-plus-pagina"></a>Prusa CORE One+ (Gen 2) Assembly kit

| Campo | Valore |
|---|---|
| Id | `prusa-core-one-plus-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/prusa-core-one-kit/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «Build Volume 250 × 220 × 270 mm», ugello «Nozzle brass CHT - 0.4 mm» |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-prusa-xl-plus-cinque-teste-pagina"></a>Prusa XL+ Five-Head

| Campo | Valore |
|---|---|
| Id | `prusa-xl-plus-cinque-teste-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/original-prusa-xl-assembled-5-toolhead-3d-printer/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume e utensili: «up to 360 × 360 × 360 mm (46.7 liters) using up to five materials»; «With up to five toolheads»; diametro dell'ugello di serie non indicato |
| Voci che la usano | 2 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-prusa-xl-plus-pagina"></a>Prusa XL+ Single-Tool

| Campo | Valore |
|---|---|
| Id | `prusa-xl-plus-pagina` |
| Editore | Prusa Research a.s. |
| Link | <https://www.prusa3d.com/product/original-prusa-xl-assembled-single-toolhead-3d-printer/> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Volume di stampa e ugello di serie: «360 × 360 × 360 mm build volume»; diametro dell'ugello di serie non indicato nella pagina |
| Voci che la usano | 1 |
| Note | Pagina letta nel browser integrato il 2026-10-31 (testo caricato dalla pagina). |

### <a id="fonte-prusaslicer-3mf-sorgente"></a>PrusaSlicer 2.9.7 – src/libslic3r/Format/3mf.cpp e PrintConfig.cpp

| Campo | Valore |
|---|---|
| Id | `prusaslicer-3mf-sorgente` |
| Editore | Prusa Research (GitHub) |
| Link | <https://github.com/prusa3d/PrusaSlicer/blob/version_2.9.7/src/libslic3r/Format/3mf.cpp> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | AGPL-3.0 (solo lettura, nessun codice copiato). |
| Dati usati | Formato di progetto 3MF di PrusaSlicer: Metadata/Slic3r_PE_model.config (object/volume con firstid e lastid, metadata type="volume" key="extruder"), Metadata/Slic3r_PE.config (righe «; chiave = valore»: layer_height, spiral_vase, bottom_solid_layers, top_solid_layers, perimeters, extruder_colour), Metadata/Prusa_Slicer_custom_gcode_per_print_z.xml (custom_gcodes_per_print_z/code con print_z, type, extruder, color, extra; mode) |
| Voci che la usano | 2 |
| Note | Codice sotto AGPL-3.0: consultato in sola lettura per i nomi di file, elementi e chiavi del formato; nessuna riga copiata o adattata. Versione stabile 2.9.7 (il ramo master è la 3.0 in anteprima, con un'altra struttura del codice). |

### <a id="fonte-qidi-q2-pagina"></a>QIDI Q2

| Campo | Valore |
|---|---|
| Id | `qidi-q2-pagina` |
| Editore | QIDI Technology |
| Link | <https://qidi3d.com/products/qidi-q2> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | «Print Size (W*D*H)» «270*270*256 mm»; «Nozzle Diameter» «0.4mm»; «Compatible with QIDI Box ( Multi-color )» |
| Voci che la usano | 2 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-qidistudio-readme"></a>QIDIStudio (README del repository)

| Campo | Valore |
|---|---|
| Id | `qidistudio-readme` |
| Editore | QIDI Technology (GitHub) |
| Link | <https://github.com/QIDITECH/QIDIStudio> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Famiglia del formato 3MF: «QIDIStudio is based on BambuStudio by Bambu Lab.» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Licenza del repository AGPL-3.0: letto solo il README. |

### <a id="fonte-prusa-help-3mf"></a>Saving projects as 3MF

| Campo | Valore |
|---|---|
| Id | `prusa-help-3mf` |
| Editore | Prusa Research a.s. (Prusa Knowledge Base) |
| Link | <https://help.prusa3d.com/article/saving-projects-as-3mf_1773> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Esistenza del formato di progetto 3MF di PrusaSlicer (oggetti, impostazioni e modificatori salvati nel file) |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. Letto solo il titolo e il collegamento; i dettagli del formato vengono dal codice (prusaslicer-3mf-sorgente). |

### <a id="fonte-vimar-portalampada-e27-02107"></a>Scheda prodotto Vimar 02107 – Portalampada E27 M10x1 camicia filettata

| Campo | Valore |
|---|---|
| Id | `vimar-portalampada-e27-02107` |
| Editore | Vimar SpA |
| Link | <https://www.vimar.com/it/it/catalog/product/download-pdf/code/02107?type=.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati (la scheda rimanda alle Condizioni di utilizzo del sito Vimar). |
| Dati usati | Raccordo M10x1 del portalampada E27 («Portalampade E27, raccordo M10x1 con vite di blocco, camicia filettata») |
| Voci che la usano | 1 |
| Note | Testo letto dal PDF della scheda. La scheda non riporta le dimensioni del corpo del portalampada (le misure indicate sono quelle dell'imballo). |

### <a id="fonte-vimar-portalampada-e14-02127"></a>Scheda prodotto Vimar 02127 – Portalampada E14 M10x1 camicia filettata

| Campo | Valore |
|---|---|
| Id | `vimar-portalampada-e14-02127` |
| Editore | Vimar SpA |
| Link | <https://www.vimar.com/it/it/catalog/product/download-pdf/code/02127?type=.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati (la scheda rimanda alle Condizioni di utilizzo del sito Vimar). |
| Dati usati | Raccordo M10x1 del portalampada E14 («Portalampade E14, raccordo M10x1 con vite di blocco, camicia filettata») |
| Voci che la usano | 1 |
| Note | Testo letto dal PDF della scheda. La scheda non riporta le dimensioni del corpo del portalampada (le misure indicate sono quelle dell'imballo). |

### <a id="fonte-vimar-portalampada-gu10-02378"></a>Scheda prodotto Vimar 02378 – Portalampada per alogene GU10/GZ10 2A/250V

| Campo | Valore |
|---|---|
| Id | `vimar-portalampada-gu10-02378` |
| Editore | Vimar SpA |
| Link | <https://www.vimar.com/it/it/catalog/product/download-pdf/code/02378?type=.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati (la scheda rimanda alle Condizioni di utilizzo del sito Vimar). |
| Dati usati | Raccordo M10x1 del portalampada GU10 («Fori passanti per viti M3, raccordo M10x1») |
| Voci che la usano | 1 |
| Note | Testo letto dal PDF della scheda. La scheda non riporta le dimensioni del corpo del portalampada (le misure indicate sono quelle dell'imballo). |

### <a id="fonte-kanlux-hldr-e27-02160"></a>Scheda tecnica Kanlux 02160 HLDR-E27 – Portalampada E27

| Campo | Valore |
|---|---|
| Id | `kanlux-hldr-e27-02160` |
| Editore | Kanlux S.A. |
| Link | <https://www.kanlux.com/storage/products/techniczna/it/2160.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. La scheda dice che i dati «non sono legalmente vincolanti». |
| Dati usati | Peso unitario netto 52 g (attacco E27, altezza 47 mm), usato come massa predefinita del portalampada nel controllo di stabilità |
| Voci che la usano | nessuna (per ora) |
| Note | Testo estratto dal PDF con pdftotext (data di emissione della scheda 15.11.2022). La scheda non dice il materiale del corpo. È un portalampada E27 nudo: con raccordo, ghiera o un portalampada diverso il peso cambia, per questo il campo è modificabile. |

### <a id="fonte-snapmaker-u1-specifiche"></a>Snapmaker U1 – Specs

| Campo | Valore |
|---|---|
| Id | `snapmaker-u1-specifiche` |
| Editore | Snapmaker |
| Link | <https://www.snapmaker.com/snapmaker-u1/specs> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | «Toolheads Included» 4; «Build Volume» «270mm × 270mm × 270mm»; «Nozzle Diameter» «0.4mm»; «Supported Slicer» «Snapmaker Orca, OrcaSlicer» |
| Voci che la usano | 2 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-vossloh-schwabe-standard-2018"></a>Standard Components 2018 – Lampholders for incandescent lamps with base E14 / E27 (catalogo, pagine 23, 25 e 26)

| Campo | Valore |
|---|---|
| Id | `vossloh-schwabe-standard-2018` |
| Editore | Vossloh-Schwabe |
| Link | <https://www.vossloh-schwabe.com/fileadmin/user_upload/Service_und_Downloads/Literatur/Broschueren_und_Kataloge/Standard-Components_Africa_2018.pdf> |
| Tipo | Scheda tecnica del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-31 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Ingombro dei portalampada con cappuccio M10x1: E27 tipo 64401 (43,8 mm, Ø 38,5) con cappuccio 85070 (17,5 mm); E14 tipo 64001 (42 mm, Ø 26,6) con cappuccio 85075 (14,5 mm) |
| Voci che la usano | 2 |
| Note | Quote lette dai disegni. L'altezza montata è la somma di portalampada e cappuccio, che si aggancia sul bordo: il catalogo non la dichiara. Altri modelli e marche hanno misure diverse. |

### <a id="fonte-tp-link-tl-pb10000-pagina"></a>TL-PB10000 – 10000mAh Power Bank

| Campo | Valore |
|---|---|
| Id | `tp-link-tl-pb10000-pagina` |
| Editore | TP-Link |
| Link | <https://www.tp-link.com/baltic/products/details/tl-pb10000.html> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Misure, massa, corrente in uscita |
| Voci che la usano | 1 |
| Note | Dichiara solo la capacità delle celle a 3,7 V. |

### <a id="fonte-qidi-box-guida"></a>Tutorial for Multi-Color Printing: Connection and Use of QIDI BOX

| Campo | Valore |
|---|---|
| Id | `qidi-box-guida` |
| Editore | QIDI Technology |
| Link | <https://qidi3d.com/blogs/guides/how-to-setup-multi-color-3d-printing> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-11-06 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | «Filament slots per box» 4; «Up to four QIDI BOX units can be chained to one printer for 16 colours or materials»; «The QIDI BOX is compatible with the Q2C, Q2, Plus 4 and Max4»; «Slicer required» «QIDI Studio» |
| Voci che la usano | 1 |
| Note | Pagina letta da un agente di lettura web il 2026-11-06. |

### <a id="fonte-varta-energy-10000-pagina"></a>VARTA Power Bank Energy 10000 (tipo 57976)

| Campo | Valore |
|---|---|
| Id | `varta-energy-10000-pagina` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/en/consumer/product-categories/portable-power/power-bank-energy-10000> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Misure, massa, capacità nominale in uscita a 5 V |
| Voci che la usano | 1 |
| Note | Lo spegnimento automatico a basso consumo non è dichiarato. |

### <a id="fonte-varta-energy-15000-pagina"></a>VARTA Power Bank Energy 15000 (tipo 57977)

| Campo | Valore |
|---|---|
| Id | `varta-energy-15000-pagina` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/en/consumer/product-categories/portable-power/power-bank-energy-15000> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Misure, massa, capacità nominale in uscita a 5 V |
| Voci che la usano | 1 |
| Note | Lo spegnimento automatico a basso consumo non è dichiarato. |

### <a id="fonte-varta-energy-5000-pagina"></a>VARTA Power Bank Energy 5000 (tipo 57975)

| Campo | Valore |
|---|---|
| Id | `varta-energy-5000-pagina` |
| Editore | VARTA Consumer Batteries |
| Link | <https://www.varta-ag.com/en/consumer/product-categories/portable-power/power-bank-energy-5000> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Misure, massa, capacità nominale in uscita a 5 V |
| Voci che la usano | 1 |
| Note | Lo spegnimento automatico a basso consumo non è dichiarato. |

### <a id="fonte-superlightingled-larghezze-strisce"></a>What LED Strip Widths Are Available?

| Campo | Valore |
|---|---|
| Id | `superlightingled-larghezze-strisce` |
| Editore | SuperLightingLED |
| Link | <https://superlightingled.com/blog/what-led-strip-widths-are-available> |
| Tipo | Documentazione del produttore |
| Affidabilità | media |
| Consultata il | 2026-10-30 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Larghezze più comuni delle strisce LED: «The three common widths of led strip lights are 8mm, 10mm, and 12mm» |
| Voci che la usano | 1 |
| Note | Articolo di un produttore di strisce LED (aggiornato il 3 gennaio 2025), non una scheda tecnica: le larghezze sono valori tipici. |

### <a id="fonte-xiaomi-pb-22w-lite-panoramica"></a>Xiaomi Power Bank 10000mAh 22.5W Lite – Overview

| Campo | Valore |
|---|---|
| Id | `xiaomi-pb-22w-lite-panoramica` |
| Editore | Xiaomi |
| Link | <https://www.mi.com/global/product/xiaomi-power-bank-10000mah-22w-lite/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-29 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Massa, modalità per i piccoli consumi |
| Voci che la usano | 2 |

### <a id="fonte-xiaomi-pb-22w-lite-specifiche"></a>Xiaomi Power Bank 10000mAh 22.5W Lite – Specs

| Campo | Valore |
|---|---|
| Id | `xiaomi-pb-22w-lite-specifiche` |
| Editore | Xiaomi |
| Link | <https://www.mi.com/global/product/xiaomi-power-bank-10000mah-22w-lite/specs/> |
| Tipo | Documentazione del produttore |
| Affidabilità | alta |
| Consultata il | 2026-12-29 |
| Licenza o termini | Da verificare – singoli valori citati. |
| Dati usati | Modello, misure, capacità nominale a 5 V, corrente in uscita |
| Voci che la usano | 1 |

## Limiti e precisione

- I risultati della simulazione sono stime, indicativamente ±20–30% senza calibrazione del materiale, non calcoli certificati.
- I valori delle norme tecniche (es. livelli di illuminamento consigliati) sono indicativi e arrotondati: non sostituiscono la norma.
- I dati dei produttori possono cambiare: la data di consultazione indica quando sono stati controllati.
- Per segnalare un errore, indica l'id della fonte o della voce e il valore corretto con il link alla fonte.
