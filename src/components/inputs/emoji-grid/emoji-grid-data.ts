/** Emoji catalogue for the picker: groups, names and search words. A trailing "t" marks emoji that take a skin tone. */
export type Entry = { base: string; name: string; words: string; tone: boolean }
export type Category = { id: string; label: string; icon: string; entries: Entry[] }

const raw: Record<string, { label: string; icon: string; list: string[] }> = {
  smileys: { label: 'Faces', icon: '🙂', list: [
    '😀|grinning|happy smile', '😃|grin|happy', '😄|smile|happy joy', '😁|beaming|grin', '😆|laughing|lol', '😅|sweat smile|relief', '🤣|rofl|lol laugh', '😂|tears of joy|laugh lol', '🙂|slight smile|ok', '🙃|upside down|silly',
    '😉|wink|flirt', '😊|blush|happy', '😇|angel|halo innocent', '🥰|smiling hearts|love', '😍|heart eyes|love', '🤩|star struck|wow', '😘|blowing kiss|love', '😋|yum|tasty', '😛|tongue|playful', '😜|wink tongue|silly',
    '🤪|zany|crazy', '🤔|thinking|hmm', '🤫|shush|quiet', '🤭|giggle|oops', '😎|cool|sunglasses', '🤓|nerd|glasses', '🥳|party face|celebrate', '😏|smirk|sly', '😒|unamused|meh', '🙄|eye roll|annoyed',
    '😬|grimace|awkward', '😌|relieved|calm', '😴|sleeping|zzz tired', '😷|mask|sick', '🤒|fever|sick', '🥵|hot face|sweating', '🥶|cold face|freezing', '😵|dizzy|woozy', '🤯|mind blown|shock', '🥲|touched|tear',
    '😢|crying|sad', '😭|sobbing|sad', '😡|angry|mad', '😱|scream|fear', '😳|flushed|embarrassed', '🥺|pleading|please', '🫡|salute|respect', '👀|eyes|look', '💀|skull|dead',
  ] },
  gestures: { label: 'Hands', icon: '👋', list: [
    '👍|thumbs up|like yes approve|t', '👎|thumbs down|dislike no|t', '👏|clap|applause bravo|t', '🙌|raised hands|celebrate hooray|t', '🤝|handshake|deal agree', '🙏|folded hands|thanks please pray|t',
    '✌️|peace|victory|t', '🤞|crossed fingers|luck|t', '👌|ok hand|perfect|t', '🤌|pinched fingers|italian|t', '👋|wave|hello bye|t', '💪|strong|muscle flex|t', '☝️|point up|one|t', '🫶|heart hands|love|t',
    '🤙|call me|shaka|t', '✋|raised hand|stop high five|t', '🖐️|hand splayed|five|t', '✍️|writing|write|t',
  ] },
  nature: { label: 'Animals and plants', icon: '🐻', list: [
    '🐶|dog|puppy pet', '🐱|cat|kitten pet', '🐭|mouse|rodent', '🐹|hamster|pet', '🐰|rabbit|bunny', '🦊|fox|clever', '🐻|bear|teddy', '🐼|panda|bear', '🐨|koala|australia', '🐯|tiger|cat', '🦁|lion|king', '🐮|cow|moo',
    '🐷|pig|oink', '🐸|frog|toad', '🐵|monkey|ape', '🐔|chicken|hen', '🐧|penguin|cold', '🐦|bird|tweet', '🦉|owl|wise', '🦄|unicorn|magic', '🐝|bee|honey', '🦋|butterfly|insect', '🐢|turtle|slow', '🐙|octopus|sea',
    '🐬|dolphin|sea', '🌸|blossom|flower spring', '🌻|sunflower|flower', '🌲|evergreen|tree', '🌵|cactus|desert', '🍀|clover|luck', '🌈|rainbow|pride', '⭐|star|favorite', '🌙|moon|night', '☀️|sun|sunny',
  ] },
  food: { label: 'Food and drink', icon: '🍕', list: [
    '🍎|apple|fruit', '🍐|pear|fruit', '🍊|orange|fruit', '🍋|lemon|fruit sour', '🍌|banana|fruit', '🍉|watermelon|fruit', '🍇|grapes|fruit', '🍓|strawberry|fruit', '🍑|peach|fruit', '🥑|avocado|toast', '🥕|carrot|vegetable',
    '🌽|corn|maize', '🍞|bread|toast', '🧀|cheese|dairy', '🍳|cooking|egg fry', '🥞|pancakes|breakfast', '🍔|burger|hamburger', '🍟|fries|chips', '🍕|pizza|slice', '🌮|taco|mexican', '🍣|sushi|japan', '🍜|noodles|ramen',
    '🍩|donut|sweet', '🍪|cookie|biscuit', '🎂|birthday cake|party', '🍫|chocolate|sweet', '🍿|popcorn|movie', '☕|coffee|hot drink', '🍵|tea|green', '🍺|beer|pub', '🍷|wine|glass', '🥂|cheers|champagne toast',
  ] },
  activities: { label: 'Play and sport', icon: '⚽', list: [
    '⚽|soccer|football', '🏀|basketball|hoops', '🏈|american football|rugby', '⚾|baseball|ball', '🎾|tennis|racket', '🏐|volleyball|beach', '🎱|pool|billiards', '🏓|ping pong|table tennis', '🏆|trophy|win champion', '🥇|gold medal|first',
    '🎯|target|bullseye goal', '🎮|video game|gaming', '🎲|dice|game', '🎨|art|palette paint', '🎬|clapper|movie film', '🎤|microphone|sing', '🎧|headphones|music', '🎸|guitar|rock', '🎹|piano|keys', '🎉|party popper|celebrate tada', '🎊|confetti|celebrate',
  ] },
  travel: { label: 'Travel and places', icon: '🚀', list: [
    '🚗|car|drive', '🚕|taxi|cab', '🚌|bus|transport', '🚲|bicycle|bike', '🛵|scooter|moped', '✈️|airplane|flight plane', '🚀|rocket|launch space ship', '🛸|ufo|flying saucer', '🚢|ship|boat', '🚂|train|locomotive',
    '🏠|house|home', '🏢|office|building', '🏥|hospital|health', '🏫|school|learn', '🏰|castle|fort', '🗼|tower|tokyo', '🌍|globe|earth world', '🗺️|map|travel', '🏔️|mountain|snow', '🏖️|beach|holiday', '🌋|volcano|lava', '⛺|camping|tent',
  ] },
  objects: { label: 'Objects', icon: '💡', list: [
    '💡|idea|light bulb', '📱|phone|mobile', '💻|laptop|computer', '⌨️|keyboard|type', '🖥️|desktop|monitor', '🖨️|printer|print', '📷|camera|photo', '📺|tv|television', '⏰|alarm|clock', '⌛|hourglass|time wait',
    '🔋|battery|power', '🔌|plug|electric', '💰|money bag|cash', '💳|credit card|payment', '📦|package|box ship', '📌|pin|pushpin', '📎|paperclip|attach', '✂️|scissors|cut', '🔒|lock|secure', '🔑|key|password',
    '🔧|wrench|tool', '🔨|hammer|build', '🧪|test tube|experiment', '📝|memo|note write', '📚|books|read', '📅|calendar|date', '📈|chart up|growth', '🐛|bug|insect defect', '🛠️|tools|settings',
  ] },
  symbols: { label: 'Signs and hearts', icon: '❤️', list: [
    '❤️|red heart|love', '🧡|orange heart|love', '💛|yellow heart|love', '💚|green heart|love', '💙|blue heart|love', '💜|purple heart|love', '🖤|black heart|love', '💯|hundred|perfect score', '✅|done|check mark complete',
    '❌|cross mark|no wrong', '⚠️|warning|caution', '❓|question|help', '❗|exclamation|alert', '➕|plus|add', '➖|minus|remove', '✔️|check|tick', '💬|speech bubble|comment chat', '💤|zzz|sleep', '🔔|bell|notification',
    '✨|sparkles|magic new', '💥|collision|boom', '🔥|fire|hot lit', '🎵|music note|song', '🆗|ok button|okay', '🆕|new button|fresh',
  ] },
}

export const categories: Category[] = Object.entries(raw).map(([id, c]) => ({
  id, label: c.label, icon: c.icon,
  entries: c.list.map((row) => { const [base, name, words, tone] = row.split('|'); return { base, name, words: words ?? '', tone: tone === 't' } }),
}))
export const everything: Entry[] = categories.flatMap((c) => c.entries)
export const popular = ['👍', '❤️', '😂', '🎉', '🙏', '🔥', '😊', '👀', '✅', '🙌', '💯', '😍', '🤔', '👏', '🚀', '😅', '🥳', '👋']
export const toneNames = ['Default', 'Light', 'Medium light', 'Medium', 'Medium dark', 'Dark']
