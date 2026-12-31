// The people one meets: who they are, what they hold and how they stand. Events name them in their "with" list. Original artwork made for this game.

export const BLACK = '#2a3238';
export const person = (who, pose = 'stand', weapon = 'fists') => ({ who, pose, weapon });
export const man = (name, age, look = {}, more = {}) => ({ name, age, gender: 'male', look: { beard: false, bald: false, ...look }, ...more });
export const woman = (name, age, look = {}, more = {}) => ({ name, age, gender: 'female', look, ...more });

export const FOLK = {
  // the village
  neighbour: person(man('Gontran', 47, { cloth: '#6b5a48', beard: true, helm: 'hat' })),
  neighbour_woman: person(woman('Berthe', 50, { cloth: '#6a5a78', apron: '#a89c82', helm: 'hood', hood: '#8a5a52' })),
  torch_man: person(man('Colin', 38, { cloth: '#7a6248', beard: true }), 'bear', 'torch'),
  torch_woman: person(woman('Aude', 44, { cloth: '#46586b', helm: 'hood', hood: '#54636d' }), 'bear', 'fork'),
  old_woman: person(woman('Gudule', 74, { cloth: '#54636d', long: true, helm: 'hood', hood: '#6a5a78' })),
  old_man: person(man('Anselme', 73, { cloth: '#5d564c', beard: true }), 'bear', 'crook'),
  widow: person(woman('Odile', 48, { cloth: BLACK, long: true, helm: 'hood', hood: BLACK })),
  innkeeper: person(man('Hubert', 47, { apron: '#cbb894', cloth: '#6b5a48', beard: true, bald: true }), 'hold', 'mug'),
  baker: person(man('Firmin', 51, { apron: '#e3e6de', cloth: '#8a806b', bald: true, trousers: '#6b6354' }), 'hold', 'bread'),
  miller: person(man('Landry', 54, { apron: '#cbb894', cloth: '#a9b4b4', beard: true, helm: 'hat', hood: '#8a969b' }), 'hands'),
  shepherd: person(man('Perrin', 36, { cloth: '#a89c82', cloak: '#6b6354', helm: 'hood', hood: '#86694f' }), 'bear', 'crook'),
  smith: person(man('Osric', 56, { apron: '#5d4836', cloth: '#8a5f4c', beard: true, bald: true, build: 'orc' }), 'stand', 'hammer'),
  battered_woman: person(woman('Agnes', 31, { cloth: '#5b6a74' }), 'weary'),
  gravedigger: person(man('Barnabe', 63, { cloth: '#54483c', beard: true, helm: 'hat', hood: '#3f4a52' }), 'stand', 'spade'),
  digger: person(man('Thierry', 36, { cloth: '#46505a', helm: 'hat', hood: BLACK, beard: true }), 'stand', 'spade'),
  digger_woman: person(woman('Isaure', 45, { cloth: '#46505a', helm: 'hood', hood: BLACK }), 'hold', 'lantern'),
  bearer: person(man('Mathurin', 33, { cloth: '#54483c', helm: 'hood', hood: '#54483c' }), 'weary'),
  midwife: person(woman('Radegonde', 61, { cloth: '#4e6a63', apron: '#e3e6de', helm: 'hood', hood: '#cbb894' })),
  hangman: person(man('Ambroise', 44, { cloth: '#3a302e', helm: 'sack', build: 'orc' }), 'stand', 'axe'),
  fair_teller: person(woman('Zelda', 58, { cloth: '#6a5a78', long: true, helm: 'hood', hood: '#8a4a44' }), 'reach'),
  blind_man: person(man('Bertin', 66, { cloth: '#6b6354', beard: true, long: true }), 'bear', 'crook'),
  glazier: person(man('Colas', 49, { cloth: '#4e6a63', apron: '#8a969b', helm: 'hat', hood: '#54636d' })),
  carpenter: person(man('Evrard', 52, { cloth: '#86694f', apron: '#5d4836', beard: true }), 'hold', 'paper'),
  fishmonger: person(man('Gilles', 43, { cloth: '#46586b', apron: '#a9b4b4', bald: true }), 'hold', 'paper'),
  dealer: person(man('Fulbert', 57, { cloth: '#6b5a48', long: true, helm: 'topper', hood: '#4a4038' })),
  patient: person(man('Eudes', 39, { cloth: '#cbb894', trousers: '#a89c82' }), 'weary'),
  mother_in_law: person(woman('Clotilde', 67, { cloth: '#8a5a52', apron: '#cbb894', long: true, helm: 'hood', hood: '#4e6a63' })),

  // those who count, write and command
  priest: person(man('Orvin', 55, { cloth: '#cfd4cc', long: true, bald: true, cloak: '#8a969b' })),
  monk: person(man('Anthelme', 48, { cloth: '#6b5140', long: true, helm: 'hood', hood: '#5d4836' })),
  taxman: person({ name: 'Grumbar', age: 46, gender: 'male', race: 'orc', look: { cloth: BLACK, long: true, helm: 'hat', hood: '#2a353e' } }, 'hold', 'paper'),
  clerk: person(man('Philibert', 59, { cloth: '#46505a', long: true, bald: true }), 'hold', 'paper'),
  notary: person(man('Aubert', 62, { cloth: BLACK, long: true, helm: 'topper' }), 'hold', 'paper'),
  professor: person(man('Theodore', 71, { cloth: '#6a5a78', long: true, beard: true, helm: 'hat', hood: '#54415c' }), 'point'),
  doctor: person(man('Lambert', 60, { cloth: BLACK, long: true, helm: 'topper' }), 'hold', 'knife'),
  noble: person(man('Enguerrand', 28, { cloth: '#6a5a78', cloak: '#8a4a44', helm: 'feather', hood: '#54415c' })),
  lord: person(man('Thibert', 60, { cloth: '#8a4a44', cloak: '#54415c', long: true, beard: true }), 'sit'),
  heir: person(man('Renaud', 34, { cloth: '#4e6a63', cloak: '#46586b', helm: 'feather', hood: '#2f463f' }), 'hold', 'purse'),
  bailiff: person(man('Gauvain', 53, { cloth: '#8a4a44', long: true, helm: 'hat', hood: BLACK, beard: true }), 'hold', 'paper'),
  inspector: person(man('Isidore', 45, { cloth: '#54636d', long: true, helm: 'topper' }), 'point'),
  recruiter: person(man('Raoul', 41, { helm: 'kettle', beard: true }, { armour: 'mail' }), 'hold', 'paper'),
  soldier: person(man('Hugues', 27, { helm: 'kettle' }, { armour: 'mail' }), 'bear', 'spear'),
  tired_soldier: person(man('Josselin', 24, { helm: 'kettle' }, { armour: 'padded' }), 'weary'),
  general: person(man('Childebrand', 62, { cloak: '#8a4a44', beard: true, plume: '#e3e6de' }, { armour: 'plate' }), 'point'),
  veteran: person(man('Gaspard', 68, { beard: true, helm: 'hat', hood: '#5d564c' }, { armour: 'mail' }), 'rest'),
  rider: person(man('Yvain', 26, { cloth: '#8a4a44', helm: 'feather', hood: '#8a4a44' }), 'hold', 'paper'),

  // trade
  merchant: person(man('Godefroy', 50, { cloth: '#4e6a63', long: true, helm: 'hat', hood: '#2f463f', beard: true })),
  rival: person(man('Baudouin', 42, { cloth: '#a8935c', long: true, helm: 'feather', hood: '#8a4a44' }), 'cheer'),
  quack: person(man('Desire', 52, { cloth: '#7c9a86', long: true, helm: 'topper', skin: '#a9b0ac' }), 'hold', 'bottle'),
  carter: person(man('Foulques', 40, { cloth: '#6b5a48', helm: 'hood', hood: '#54483c' }), 'hold', 'lantern'),
  debt_collector: person(man('Amaury', 44, { cloth: '#46586b', cloak: BLACK, helm: 'topper' }), 'hold', 'paper'),
  brute: person({ name: 'Morg', age: 33, gender: 'male', race: 'orc', look: { cloth: '#4a4038' } }, 'stand', 'cudgel'),

  // elves, dwarves, orcs and others
  old_elf: person({ name: 'Ilvane', age: 68, gender: 'male', race: 'elf', look: { cloth: '#4e6a63', long: true, longHair: true, hair: '#cfd4cc', beard: false } }, 'sit', 'mug'),
  elf_woman: person({ name: 'Naelis', age: 64, gender: 'female', race: 'elf', look: { cloth: '#6a5a78', long: true, hair: '#cfd4cc' } }),
  dwarf_guide: person({ name: 'Brokk', age: 48, gender: 'male', race: 'dwarf', look: { cloth: '#8a5a52', helm: 'kettle' } }, 'hold', 'lantern'),
  old_orc: person({ name: 'Urgoz', age: 71, gender: 'male', race: 'orc', look: { cloth: '#5d564c', beard: true, hair: '#9aa3a5' } }, 'sit'),
  bridge_thing: person(man('Rougne', 40, { build: 'ogre', skin: '#76876f', cloth: '#4a4640', trousers: '#3a3f38', boots: '#66765f', bald: true }), 'hold', 'poker'),

  // children
  boy: person(man('Lubin', 9)),
  girl: person(woman('Lison', 7)),
  big_boy: person(man('Robin', 13), 'point'),
  thief_girl: person(woman('Nine', 8, { boots: '#c79a80', cloth: '#6b6354' })),
  grey_boy: person(man('Jacquot', 9, { boots: '#a9b0ac', trousers: '#8a969b' }), 'rush'),

  // the dead who mean no harm
  polite_dead: person(man('Honore', 58, { cloth: '#5d6f7c', long: true, helm: 'topper' }, { dead: true })),
  dead_man: person(man('Thibaut', 66, { cloth: '#6b6354' }, { dead: true })),
  dead_woman: person(woman('Marthe', 52, { cloth: '#5d5563', long: true }, { dead: true })),
  dead_couple: person(man('Renier', 41, { cloth: '#4e6a63' }, { dead: true })),
  dead_baron: person(man('Baron', 61, { cloth: '#8a4a44', cloak: '#54415c', long: true, beard: true }, { dead: true }), 'sit'),
  dead_armoured: person(man('Aymar', 40, { plume: null }, { dead: true, armour: 'plate' }), 'weary'),
  saint: person(man('Orvin', 70, { cloth: '#e3e6de', skin: '#e3e6de', trousers: '#cfd4cc', boots: '#cfd4cc', bald: true, ribs: true }, { dead: true })),
  pale_customer: person(man('Silvere', 55, { cloth: BLACK, long: true, helm: 'topper' }, { dead: true }), 'hold', 'purse'),
  elder_dead: person(woman('Mahaut', 71, { cloth: '#54636d', long: true }, { dead: true }), 'sit'),
};
