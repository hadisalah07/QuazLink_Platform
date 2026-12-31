/**
 * ============================================================
 *  CUSTOMIZE YOUR BIRTHDAY GIFT HERE
 *  عدّل البيانات هنا بسهولة: الاسم، الرسالة، والذكريات (الصور والكلام)
 * ============================================================
 */
window.BIRTHDAY_CONFIG = {
  // Recipient & sender names
  recipientName: "Sarah",
  senderName: "Khaled",
  ageLabel: "Happy Birthday",

  // Act 1: Gift box hint text
  giftTitle: "A little gift for you",
  giftHint: "Hold the lighter flame on the ribbon seal to unwrap it",

  // Act 2: Cake & candles
  candleCount: 5, // Try 3 to 7 for best spacing
  cakePlaceHint: "Drag the candles onto the cake",
  cakeLightHint: "Now light each candle with the lighter",
  wishTitle: "Close your eyes & make a wish...",
  wishSubtitle: "Watch the candles melt to unlock your surprise",

  // How long candles take to melt (in seconds)
  meltDurationSeconds: 8,

  // Act 4: Memories section header
  memoriesEyebrow: "Unlocked just for you",
  memoriesTitle: "Happy Birthday, Sarah ✨",
  memoriesSubtitle:
    "Every little moment with you deserves to be kept warm like candlelight. Here are a few of my favorite memories with you.",

  // Polaroid Memory Cards
  // To use real photos: put them in an "images/" folder and set image: "images/photo1.jpg"
  // Leave image: "" to show the dreamy illustrated placeholder card.
  memories: [
    {
      image: "",
      palette: ["#f6c1a8", "#d97b93"],
      icon: "coffee",
      date: "Memory 01",
      title: "That first long laugh",
      caption:
        "I still remember how easy it felt talking to you — hours disappeared in a second.",
    },
    {
      image: "",
      palette: ["#f9d99a", "#e59866"],
      icon: "sunset",
      date: "Memory 02",
      title: "Golden hour walks",
      caption:
        "The best evenings are always the simple ones with warm light and good company.",
    },
    {
      image: "",
      palette: ["#c9b8f5", "#7f8cd9"],
      icon: "stars",
      date: "Memory 03",
      title: "Late night talks",
      caption:
        "Thank you for always listening, understanding, and making everything lighter.",
    },
    {
      image: "",
      palette: ["#a8e0d8", "#5ea3b5"],
      icon: "camera",
      date: "Memory 04",
      title: "Little adventures",
      caption:
        "Every random plan somehow turns into a story we laugh about forever.",
    },
    {
      image: "music/packwoods.mp3",
      mediaType: "spotify-local",
      cover: "images/packwoods-cover.jpg",
      trackTitle: "PACKWOODS",
      artist: "Mishaal Tamer",
      spotifyUrl: "https://open.spotify.com/track/0nQwS3QokHCfLIdGeWkU1f",
      palette: ["#f7b5c8", "#c86f99"],
      icon: "music",
      date: "Memory 05",
      title: "Our favorite songs",
      caption:
        "Some songs will always remind me of you and the energy you bring to every room.",
    },
    {
      image: "",
      palette: ["#f5d0a9", "#c97b63"],
      icon: "heart",
      date: "Memory 06",
      title: "Here’s to what’s next",
      caption:
        "May this new year bring you soft mornings, loud laughter, and dreams coming true.",
    },
  ],

  // Background ambient birthday music (loops automatically, pauses for Memory 05 / Mute)
  music: {
    src: "music/birthday-ambient.wav",
    title: "Happy Birthday (Soft Music Box)",
    volume: 0.38,
  },

  // Final heartfelt letter
  letterHeading: "A note for your new year",
  letterBody: [
    "Happy birthday to my fiancée, my favorite person, and my future wife. Thank you for turning ordinary days into memories I never want to forget. Here’s to a new year where we get one step closer to our home, our wedding, and a lifetime together.",
    "Every memory here is a reminder of how lucky I am to call you mine—here’s to loving you louder in this new year.",
    "you’re still the best part—and my favorite promise for tomorrow. Can’t wait for the day \"fiancée\" becomes \"wife.\"",
  ],
  letterClosing: "Ro7 2alpy mn gowa",
};
