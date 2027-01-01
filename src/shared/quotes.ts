export const LAUNCH_QUOTES = [
  'Did you know, running is healthy for you. Especially if it is away from the Atlas that just dropped in!',
  'A Locust is not slow. It is aggressively relocating the problem to someone else.',
  'If the Dropship doors are open, that is not a breeze. That is a schedule.',
  'Always pack extra armor. The other guy packed extra AC/20.',
  'Jump jets are just expensive opinions about gravity.',
  'Never stand in the open and announce your BV. The universe is listening.',
  'A Warhammer solves most arguments by becoming two PPCs louder.',
  'If your Scout JumpShip has one collar, treat every Dropship like a plus-one.',
  'Rations first. Heroics second. Nobody charges a hill on an empty canteen.',
  'The best storage location is the one that still exists after the raid.',
  'Unknown is a location. It is not a personality.',
  'If the ammo bin is empty, the Medium Laser suddenly looks very wise.',
  'Tanks do not jump. They negotiate with terrain until terrain gives up.',
  'Battle armor is infantry that learned to punch through a wall and invoice you for it.',
  'A DropCollar is not a suggestion. It is a parking space with opinions.',
  'When the map says woods, the Atlas hears cover. The Locust hears cardio.',
  'Always count troopers twice. Once for the roster, once for the ride home.',
  'If your fuel type says Hydrogen Cells, do not improvise with enthusiasm.',
  'A campaign without a quartermaster is just a very expensive walk.',
  'The Master List remembers the brochure. The force remembers the dents.',
  'Never nickname a unit something you cannot shout over autocannon fire.',
  'If the cargo bay is full of raw materials, congratulations, you brought a town.',
  'Long Tom does not do subtle. Subtle is for people with more time.',
  'Arrow IV is a letter. Homing is the return address.',
  'Machine guns are for the things that thought they were too small to matter.',
  'A Marauder does not enter a room. The room reconsiders its life choices.',
  'If the Dropship is named Leopard, assume something is about to pounce.',
  'Keep the JumpShip happy. Everyone else is just visiting.',
  'Heat is not a suggestion. It is a countdown with a sense of humor.',
  'If you cannot see the enemy, they can probably see your silhouette against the sunset.',
  'A good lance has a plan. A great lance has a spare plan and spare ammo.',
  'Do not park the Atlas in the infantry bay. The infantry will file a complaint.',
  'Supplies do not load themselves. Unless you count gravity, and gravity is rude.',
  'If the roster says one unit and the field says four, check Number of Units before you panic.',
  'A nickname is for the crew. The model name is for the quartermaster.',
  'Never trust a quiet sensor contact. Quiet is how ambushes introduce themselves.',
  'The best armor plating is the plating you remembered to bring.',
  'If the campaign is going well, check the fuel. Success burns hot.',
  'Infantry walk. Battle armor hops. Both still need a ride.',
  'A fighter that is Heavy is not slow. It is committed.',
  'Medium fighters are diplomats. Heavy fighters are the end of the conversation.',
  'If your storage overview is empty, someone is about to have a very educational day.',
  'Always leave room in the Dropship for the things you did not plan to salvage.',
  'A PPC argument is hard to interrupt.',
  'If the water is gone, the toiletries will not save morale.',
  'Raw materials do not shoot back. They just refuse to become a barracks on their own.',
  'Never rename a Dropship without telling the people parked inside it.',
  'The three-dot menu is not a weapon. The Atlas is.',
  'If you expand the unit row, you might notice the armor you forgot to repair.',
  'A force total is a promise. Reality is a suggestion with dice.',
  'Do not autosave your regrets. Save the roster.',
  'If the launch quote made you smile, the Atlas is still coming.',
  'Small craft are not small problems. They are problems with thrust.',
  'A docking collar used is a Dropship that remembered to come home.',
  'If the ammo breakdown says AC/20 and the bin says hope, reload.',
  'Campaigns end. Spreadsheets endure.',
  'Never let the quartermaster hear you say the cargo is "probably fine."',
  'A good storage plan survives the first surprise landing.',
  'If the unit is nicknamed and the model is Atlas, still run.',
  'Hydrogen Cells do not care about your schedule. They care about being full.',
  'The Master List is the catalog. The force is the receipt.',
  'If everything is in Unknown, you do not have logistics. You have optimism.',
  'Bring the roster. Bring the ammo. Bring the spare Dropship doors.',
  'A quiet bay is either well run or about to be very loud.'
]

export function parseQuotesFile(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line && !line.startsWith('#'))
}

export function defaultQuotesFileText(): string {
  return `${LAUNCH_QUOTES.join('\n')}\n`
}

export function pickLaunchQuote(random: () => number = Math.random, pool: readonly string[] = LAUNCH_QUOTES): string {
  const quotes = pool.length > 0 ? pool : LAUNCH_QUOTES
  const index = Math.floor(random() * quotes.length)
  return quotes[Math.max(0, Math.min(quotes.length - 1, index))]
}
