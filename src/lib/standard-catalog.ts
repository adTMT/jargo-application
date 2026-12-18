import type { LessonIcon } from "@/lib/constants";

/**
 * Ready-made courses, grouped per sector (branche). Every sector has 12
 * courses of 8 words. A company picks the sectors it wants when it starts and
 * can put each course online or take it offline later. A picked course becomes
 * a normal lesson of that company, so it can still edit the words.
 *
 * Words are written as "dutch=english photo search phrase; …", so pictures
 * work even without an AI key.
 */
type Raw = { key: string; title: string; description: string; icon: LessonIcon; courses: [title: string, words: string][] };

const RAW: Raw[] = [
  {
    key: "magazijn",
    title: "Magazijn",
    description: "Voor het werk in het magazijn en de logistiek.",
    icon: "box",
    courses: [
      ["Het magazijn", "magazijn=warehouse; stelling=pallet racking; gangpad=warehouse aisle; vak=storage shelf bin; laadperron=loading dock; kantine=staff canteen; kleedkamer=locker room; kantoor=office"],
      ["Ontvangst van goederen", "vrachtwagen=truck; levering=delivery; pakbon=packing slip; pallet=wooden pallet; doos=cardboard box; lossen=unloading truck; controleren=checking boxes; handtekening=signature"],
      ["Heftruck en transport", "heftruck=forklift; reachtruck=reach truck; palletwagen=pallet jack; elektrische palletwagen=electric pallet truck; vorken=forklift forks; batterij=forklift battery; laadstation=charging station; claxon=horn"],
      ["Orderpicken", "order=order list; handscanner=barcode scanner; barcode=barcode; picklijst=pick list; rolcontainer=roll container; artikel=product item; aantal=quantity; locatie=warehouse location label"],
      ["Inpakken", "tape=packing tape; tapepistool=tape dispenser gun; karton=cardboard; vulmateriaal=packing peanuts; folie=stretch wrap; etiket=shipping label; schaar=scissors; weegschaal=parcel scale"],
      ["Verzending", "verzending=shipping; pakket=parcel; adres=address label; container=shipping container; route=delivery route; chauffeur=truck driver; laden=loading truck; vrachtbrief=consignment note"],
      ["Voorraad", "voorraad=inventory stock; telling=stocktaking; tekort=empty shelf; schade=damaged box; retour=returned package; houdbaarheidsdatum=expiry date; batchnummer=lot number; computer=computer screen"],
      ["Veilig werken in het magazijn", "veiligheidsschoenen=steel-toe boot; fluohesje=high-visibility clothing; helm=hard hat; handschoenen=work gloves; looproute=pedestrian walkway marking; spiegel=convex safety mirror; noodstop=emergency stop button; verbandtrommel=first aid kit"],
      ["Tillen en bewegen", "tillen=lifting box correctly; rug=lower back; knieën=knees; zwaar=heavy box; licht=light box; duwen=pushing cart; trekken=pulling cart; samen tillen=team lift"],
      ["Koel- en vriesmagazijn", "koelcel=cold storage room; vriescel=freezer room; temperatuur=thermometer; thermokleding=thermal workwear; muts=beanie hat; ijs=ice; deur=warehouse door; koelwagen=refrigerated truck"],
      ["Afval en recycling", "afval=waste; papiercontainer=paper recycling container; plastic=plastic waste; restafval=general waste bin; balenpers=baler machine; gevaarlijk afval=hazardous waste; sorteren=waste sorting; afvalbak=trash can"],
      ["Afspraken en communicatie", "teamleider=team leader; werkrooster=work schedule; pauze=coffee break; overleg=team meeting; vraag=question mark; helpen=helping colleague; ziek=sick person; te laat=late clock"],
    ],
  },
  {
    key: "schoonmaak",
    title: "Schoonmaak",
    description: "Voor schoonmaakwerk in gebouwen, kantoren en bij klanten.",
    icon: "broom",
    courses: [
      ["Schoonmaakmateriaal", "bezem=broom; dweil=mop; emmer=bucket; stofzuiger=vacuum cleaner; spons=sponge; microvezeldoek=microfiber cloth; schoonmaakkar=janitorial cart; plumeau=feather duster"],
      ["Schoonmaakmiddelen", "allesreiniger=all-purpose cleaner; ontkalker=descaler; glasreiniger=glass cleaner spray; bleekwater=bleach; desinfectiemiddel=disinfectant spray; zeep=soap; doseerdop=measuring cap; gevarensymbool=hazard pictogram"],
      ["Kantoor schoonmaken", "bureau=office desk; bureaustoel=office chair; prullenbak=wastebasket; toetsenbord=keyboard; raam=window; vensterbank=windowsill; deurklink=door handle; lichtschakelaar=light switch"],
      ["Sanitair", "toilet=toilet; wastafel=sink; kraan=faucet; spiegel=bathroom mirror; toiletborstel=toilet brush; urinoir=urinal; toiletpapier=toilet paper; handdoekautomaat=paper towel dispenser"],
      ["Vloeren", "vloer=floor; tegels=floor tiles; tapijt=carpet; schrobmachine=floor scrubber; vloertrekker=floor squeegee; waarschuwingsbord=wet floor sign; plint=baseboard; deurmat=doormat"],
      ["Keuken en kantine", "koelkast=refrigerator; magnetron=microwave; vaatwasser=dishwasher; aanrecht=kitchen counter; koffiezetapparaat=coffee machine; afwasmiddel=dish soap; theedoek=tea towel; afvalbak=kitchen trash can"],
      ["Ramen en glas", "raamtrekker=window squeegee; inwasser=window washer applicator; ladder=ladder; zeem=chamois leather; glas=glass pane; strepen=streaky window; hoogwerker=aerial work platform; veiligheidsharnas=safety harness"],
      ["Afval", "vuilniszak=garbage bag; papierbak=paper recycling bin; pmd=plastic recycling bag; glasbak=glass recycling bin; restafval=general waste bin; container=wheelie bin; scherven=broken glass; naald=syringe needle"],
      ["Hygiëne en kleding", "rubberen handschoenen=rubber gloves; werkkleding=cleaning uniform; schort=apron; handen wassen=hand washing; mondmasker=face mask; veiligheidsbril=safety glasses; huid=skin; zeepdispenser=soap dispenser"],
      ["Veilig werken", "giftig=toxic symbol; bijtend=corrosive symbol; ontvlambaar=flammable symbol; ventilatie=ventilation; trap=stairs; stopcontact=power socket; snoer=electric cable; struikelen=tripping hazard"],
      ["Kleuren en codes", "rood=red bucket; blauw=blue cloth; groen=green cloth; geel=yellow rubber gloves; kleurcode=color coded cleaning cloths; doek=cleaning cloth; schoon=clean; vuil=dirty"],
      ["Werken bij de klant", "sleutel=keys; badge=access badge; alarm=alarm keypad; receptie=reception desk; klant=customer; checklist=checklist; melding=report form; lift=elevator"],
    ],
  },
  {
    key: "zorg",
    title: "Zorg",
    description: "Voor de zorg, in het ziekenhuis, het woonzorgcentrum of thuis.",
    icon: "heart",
    courses: [
      ["De kamer van de cliënt", "bed=hospital bed; nachtkastje=bedside table; bel=nurse call button; gordijn=curtain; kast=wardrobe; lamp=bedside lamp; raam=window; zetel=armchair"],
      ["Het lichaam", "hoofd=head; arm=arm; been=leg; hand=hand; voet=foot; buik=belly; rug=back; hart=heart anatomy"],
      ["Persoonlijke verzorging", "washandje=washcloth; handdoek=towel; zeep=soap; tandenborstel=toothbrush; kam=comb; scheermes=razor; douche=shower; deodorant=deodorant"],
      ["Hulpmiddelen", "rolstoel=wheelchair; rollator=rollator; tillift=patient lift; ziekenhuisbed=hospital bed; douchestoel=shower chair; wandelstok=walking cane; krukken=crutches; glijzeil=slide sheet"],
      ["Eten en drinken", "ontbijt=breakfast; middagmaal=lunch plate; avondeten=dinner plate; beker=drinking cup; tuitbeker=sippy cup; slabbetje=adult bib; water=glass of water; dieet=diet food"],
      ["Medicijnen", "medicijnen=medication pills; pil=pill; zalf=ointment; druppels=eye drops; spuit=syringe; medicijnrol=pill organizer; voorschrift=prescription; apotheek=pharmacy"],
      ["Metingen", "thermometer=medical thermometer; bloeddrukmeter=sphygmomanometer; weegschaal=bathroom scale; hartslag=pulse measurement; koorts=fever; bloedsuiker=glucose meter; saturatiemeter=pulse oximeter; dossier=medical record"],
      ["Hygiëne en infectie", "handschoenen=disposable gloves; mondkapje=surgical mask; schort=isolation gown; desinfectiemiddel=hand sanitizer; handen wassen=hand washing; afvalbak=medical waste bin; naaldcontainer=sharps container; schone was=clean linen"],
      ["Pijn en klachten", "pijn=pain; hoofdpijn=headache; buikpijn=stomach ache; misselijk=nausea; duizelig=dizzy; moe=tired; hoesten=coughing; vallen=fall elderly"],
      ["Bewegen en transfer", "opstaan=standing up from chair; zitten=sitting; liggen=lying in bed; draaien=turning patient in bed; wandelen=walking with walker; transfer=patient transfer; steunen=supporting elderly; rem=wheelchair brake"],
      ["Communicatie met de cliënt", "goedemorgen=good morning; naamkaartje=name tag; luisteren=listening; uitleggen=explaining; familie=family visit; bezoek=visitor; rustig=calm; glimlach=smile"],
      ["Noodsituaties", "alarm=alarm; noodknop=emergency button; reanimatie=CPR; aed=automated external defibrillator; 112=emergency call phone; brand=fire; nooduitgang=emergency exit sign; verbandtrommel=first aid kit"],
    ],
  },
  {
    key: "horeca",
    title: "Horeca",
    description: "Voor de keuken, de bediening en het restaurant.",
    icon: "utensils",
    courses: [
      ["De keuken", "fornuis=stove; oven=kitchen oven; koelkast=refrigerator; diepvries=freezer; dampkap=range hood; aanrecht=kitchen counter; spoelbak=kitchen sink; frituur=deep fryer"],
      ["Keukengerei", "keukenmes=kitchen knife; snijplank=cutting board; koekenpan=frying pan; kookpot=cooking pot; pollepel=ladle; garde=whisk; spatel=spatula; zeef=sieve"],
      ["Groenten en fruit", "ui=onion; tomaat=tomato; aardappel=potato; wortel=carrot; sla=lettuce; paprika=bell pepper; appel=apple; citroen=lemon"],
      ["Vlees en vis", "kip=raw chicken; rundvlees=beef; varkensvlees=pork; gehakt=minced meat; vis=fish fillet; zalm=salmon; garnaal=shrimp; worst=sausage"],
      ["Bereiden", "snijden=cutting vegetables; koken=boiling water pot; bakken=frying pan cooking; grillen=grilling; mengen=mixing bowl; schillen=peeling potato; proeven=tasting food; dresseren=plating food"],
      ["Hygiëne in de keuken", "handen wassen=hand washing; haarnetje=hairnet; schort=apron; handschoenen=disposable gloves; thermometer=food thermometer; houdbaarheidsdatum=expiry date; allergenen=allergen icons; schoonmaken=cleaning kitchen"],
      ["De bediening", "menukaart=menu; bestelling=order notepad; tafel=restaurant table; stoel=restaurant chair; dienblad=serving tray; rekening=restaurant bill; fooi=tip; kassa=cash register"],
      ["Servies en bestek", "bord=dinner plate; glas=drinking glass; kopje=coffee cup; schoteltje=saucer; vork=fork; mes=table knife; lepel=spoon; servet=napkin"],
      ["Dranken", "koffie=coffee; thee=tea; water=water bottle; frisdrank=soda; sap=orange juice; bier=beer; wijn=wine glass; ijsblokjes=ice cubes"],
      ["De afwas", "vaatwasser=dishwasher; afwasmiddel=dish soap; spons=sponge; theedoek=tea towel; afdruiprek=dish rack; vet=grease; vuile vaat=dirty dishes; schone borden=clean plates stack"],
      ["Gasten ontvangen", "welkom=welcome sign; reservering=reservation book; jas=coat; vestiaire=cloakroom; wachten=waiting; gast=restaurant guest; vriendelijk=friendly waiter; klacht=complaint"],
      ["Veilig werken in de horeca", "brandwonde=burn; snijwonde=cut finger; waarschuwingsbord=wet floor sign; brandblusser=fire extinguisher; blusdeken=fire blanket; ovenwant=oven mitt; verbandtrommel=first aid kit; nooduitgang=emergency exit sign"],
    ],
  },
  {
    key: "bouw",
    title: "Bouw",
    description: "Voor de bouwplaats en het werk met gereedschap en machines.",
    icon: "hardhat",
    courses: [
      ["De bouwplaats", "bouwplaats=construction site; werfkeet=site office container; bouwhek=construction fence; bouwkraan=tower crane; container=skip container; ingang=site entrance; poort=gate; bord=construction sign"],
      ["Persoonlijke bescherming", "helm=hard hat; veiligheidsschoenen=steel-toe boot; fluohesje=high-visibility clothing; handschoenen=work gloves; veiligheidsbril=safety glasses; gehoorbescherming=earmuffs; stofmasker=dust mask; valharnas=fall arrest harness"],
      ["Handgereedschap", "hamer=hammer; schroevendraaier=screwdriver; tang=pliers; zaag=hand saw; beitel=chisel; troffel=trowel; waterpas=spirit level; rolmeter=tape measure"],
      ["Elektrisch gereedschap", "boormachine=power drill; slijpschijf=angle grinder; cirkelzaag=circular saw; decoupeerzaag=jigsaw; schroefmachine=cordless screwdriver; verlengkabel=extension cord; accu=power tool battery; lader=battery charger"],
      ["Bouwmaterialen", "baksteen=brick; cement=cement bag; zand=sand pile; beton=concrete; hout=lumber; staal=steel rebar; gipsplaat=plasterboard; isolatie=insulation"],
      ["Ladders en stellingen", "ladder=ladder; trapladder=step ladder; steiger=scaffolding; leuning=guardrail; plank=scaffold board; hoogte=working at height; vastzetten=secure ladder; hoogwerker=aerial work platform"],
      ["Metselen en beton", "metselen=bricklaying; mortel=mortar; betonmolen=concrete mixer; kruiwagen=wheelbarrow; schop=shovel; kuip=mortar tub; bekisting=formwork; trilnaald=concrete vibrator"],
      ["Machines", "graafmachine=excavator; bulldozer=bulldozer; dumper=site dumper; verreiker=telehandler; wals=road roller; aanhangwagen=trailer; kipwagen=dump truck; diesel=diesel fuel"],
      ["Meten en uitzetten", "meetlint=tape measure long; laser=laser level; potlood=carpenter pencil; plan=construction blueprint; winkelhaak=carpenter square; slaglijn=chalk line; maat=measurement; paaltje=wooden stake"],
      ["Elektriciteit en water", "kabel=electric cable; stopcontact=power socket; zekering=fuse box; buis=pipe; kraan=water tap; afvoer=drain; leiding=plumbing pipes; schakelaar=light switch"],
      ["Gevaren op de bouw", "vallen=fall hazard sign; vallende voorwerpen=falling objects sign; stroom=electric shock sign; asbest=asbestos warning; lawaai=noise; stof=dust cloud; sleuf=excavation trench; afzetlint=barrier tape"],
      ["Afspraken op de bouw", "ploegbaas=construction foreman; ploeg=construction crew; planning=schedule; werkvergunning=work permit; veiligheidsoverleg=safety meeting; pauze=coffee break; begintijd=clock; melden=report"],
    ],
  },
  {
    key: "productie",
    title: "Productie",
    description: "Voor het werk in de fabriek en aan de machine.",
    icon: "factory",
    courses: [
      ["De fabriek", "fabriek=factory; productiehal=production hall; machine=industrial machine; lopende band=conveyor belt; magazijn=warehouse; kantine=canteen; kleedkamer=locker room; prikklok=time clock"],
      ["Persoonlijke bescherming", "veiligheidsbril=safety glasses; gehoorbescherming=earmuffs; stofmasker=dust mask; handschoenen=work gloves; veiligheidsschoenen=steel-toe boot; overall=coverall; haarnet=hairnet; oordopjes=earplugs"],
      ["Aan de machine", "knop=push button; startknop=green start button; noodstop=emergency stop button; scherm=touch screen control panel; hendel=lever; afscherming=machine guard; sensor=industrial sensor; lampje=warning light"],
      ["Gereedschap", "moersleutel=wrench; schroevendraaier=screwdriver; tang=pliers; inbussleutel=allen key; hamer=hammer; schroef=screw; moer=hex nut; bout=bolt"],
      ["Kwaliteit", "kwaliteit=quality control; controle=inspection; fout=defective product; afkeur=rejected parts bin; meten=measuring; schuifmaat=vernier caliper; staal=product sample; goedgekeurd=approved stamp"],
      ["Inpakken en etiketteren", "verpakking=packaging; doos=cardboard box; etiket=label; printer=label printer; krimpfolie=shrink wrap; pallet=wooden pallet; stapelen=stacking boxes; tape=packing tape"],
      ["Voedingsindustrie", "hygiëne=food factory hygiene; haarnet=hairnet; handen wassen=hand washing; mondkapje=face mask; schort=apron; ontsmetten=sanitizing; koelcel=cold storage room; houdbaarheidsdatum=expiry date"],
      ["Ploegendienst", "vroege dienst=sunrise; late dienst=evening sunset; nachtdienst=night shift; rooster=work schedule; overdracht=shift handover; pauze=coffee break; collega=coworker; teamleider=team leader"],
      ["Storingen", "storing=machine breakdown; stilstand=stopped machine; onderhoud=machine maintenance; technieker=mechanic; melden=report form; herstelling=repair; reserveonderdeel=spare part; olie=oil can"],
      ["Veiligheid in de fabriek", "gevaar=danger sign; heet=hot surface sign; draaiende delen=rotating machinery warning; vergrendelen=lockout tagout; hangslot=padlock; brandblusser=fire extinguisher; nooduitgang=emergency exit sign; oogdouche=eyewash station"],
      ["Orde en netheid", "opruimen=tidy workplace; bezem=broom; vegen=sweeping floor; afvalbak=waste bin; gereedschapsbord=shadow board tools; markering=floor marking tape; gangpad=factory aisle; netheid=clean factory floor"],
      ["Werkinstructies", "instructie=work instruction; stappen=step by step; tekening=technical drawing; pictogram=pictogram; vraag=question mark; tonen=demonstration; begrijpen=understanding; checklist=checklist"],
    ],
  },
  {
    key: "algemeen",
    title: "Algemeen",
    description: "Basiswoorden voor elke werkplek: veiligheid, afspraken en beleefdheid.",
    icon: "shield",
    courses: [
      ["Veiligheid op de werkvloer", "helm=hard hat; veiligheidsschoenen=steel-toe boot; handschoenen=work gloves; fluohesje=high-visibility clothing; brandblusser=fire extinguisher; nooduitgang=emergency exit sign; verbandtrommel=first aid kit; pauze=coffee break"],
      ["Eerste hulp", "verband=bandage; pleister=adhesive bandage; wonde=wound; bloeden=bleeding; ijszak=ice pack; 112=emergency phone call; aed=automated external defibrillator; ehbo=first aid"],
      ["Brand en evacuatie", "brand=fire; rook=smoke; brandalarm=fire alarm; verzamelplaats=assembly point sign; trap=stairs; geen lift=no elevator in case of fire sign; blusdeken=fire blanket; sprinkler=fire sprinkler"],
      ["Je eerste werkdag", "badge=access badge; kleedkamer=locker room; kluisje=locker; werkkleding=workwear; collega=coworker; teamleider=team leader; uitleg=explaining; rondleiding=tour"],
      ["Tijd en rooster", "klok=clock; kalender=calendar; rooster=work schedule; begin=start line; einde=finish line; vandaag=today calendar; morgen=tomorrow; weekend=weekend"],
      ["Ziek melden en verlof", "ziek=sick in bed; dokter=doctor; telefoon=phone call; afspraak=appointment; verlof=vacation; vrije dag=day off; loonbrief=payslip; contract=employment contract"],
      ["Getallen", "een=number 1; twee=number 2; drie=number 3; vier=number 4; vijf=number 5; tien=number 10; honderd=number 100; helft=half"],
      ["Kleuren en vormen", "rood=red color; blauw=blue color; groen=green color; geel=yellow color; zwart=black color; wit=white color; rond=circle; vierkant=square"],
      ["Richtingen", "links=left arrow; rechts=right arrow; boven=up arrow; beneden=down arrow; vooraan=front; achteraan=behind; binnen=indoors; buiten=outdoors"],
      ["Vragen en antwoorden", "ja=thumbs up; nee=thumbs down; misschien=shrug; waarom=question why; wat=question what; waar=map pin; wanneer=clock question; hoe=instructions"],
      ["Beleefdheid", "goedemorgen=good morning; dank je wel=thank you; alstublieft=please; sorry=apology; tot morgen=goodbye wave; hallo=hello wave; graag gedaan=you're welcome; excuseer=excuse me"],
      ["Gezond werken", "water drinken=drinking water; rust=rest; slaap=sleeping; eten=healthy lunch; stress=stress; bewegen=stretching; zon=sun; pauzeruimte=break room"],
    ],
  },
];

const term = (word: string) => word.trim().replace(/\s+/g, " ").toLowerCase();
const slug = (text: string) =>
  text
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");

export type StandardCourseDef = {
  key: string;
  sector: string;
  title: string;
  description: string;
  icon: LessonIcon;
  words: [dutch: string, imageQuery: string][];
};

export type SectorDef = { key: string; title: string; description: string; icon: LessonIcon; courses: StandardCourseDef[] };

export const SECTORS: SectorDef[] = RAW.map((s) => ({
  key: s.key,
  title: s.title,
  description: s.description,
  icon: s.icon,
  courses: s.courses.map(([title, list]) => ({
    key: `${s.key}-${slug(title)}`,
    sector: s.key,
    title,
    description: s.description,
    icon: s.icon,
    words: list.split(";").map((pair) => {
      const [dutch, query] = pair.split("=");
      return [dutch.trim(), (query ?? dutch).trim()] as [string, string];
    }),
  })),
}));

export const STANDARD_COURSES: StandardCourseDef[] = SECTORS.flatMap((s) => s.courses);
export const STANDARD_KEYS = STANDARD_COURSES.map((c) => c.key) as [string, ...string[]];
export const SECTOR_KEYS = SECTORS.map((s) => s.key) as [string, ...string[]];

/** English photo-search phrases for every standard word (used when there's no AI key). */
export const STANDARD_IMAGE_QUERIES: Record<string, string> = Object.fromEntries(
  STANDARD_COURSES.flatMap((c) => c.words.map(([dutch, query]) => [term(dutch), query])),
);
