/* ------------------------------------------------------------------
   ROCK RAJESH ACADEMY – SITE DATA
   Everything on the website that is "content" lives in this file.
   Most items below are SAMPLE / DUMMY data. When the academy sends
   real photos, videos, achievements and certificates, replace them here.

   - Set SHOW_SAMPLE_TAGS to false to hide the little "Sample" labels.
   - To use a real photo, put the file in /public/images/ and set
     image: "/images/your-file.jpg" on the item.
------------------------------------------------------------------- */

export const SHOW_SAMPLE_TAGS = true;

import danceImg from '../../images/dance.jpg';
import musicImg from '../../images/music.jpg';
import actingImg from '../../images/acting.jpg';
import bharatanatyamImg from '../../images/bharatanatyam.jpg';
import kuchipudiImg from '../../images/kuchipudi.jpg';
import folkDanceImg from '../../images/folk dance.jpg';
import westernDanceImg from '../../images/western dance.jpg';
import classicalVocalImg from '../../images/Classical Vocal.jpg';
import lightFilmMusicImg from '../../images/Light & Film Music.jpg';
import keyboardImg from '../../images/Keyboard.jpg';
import rhythmPercussionImg from '../../images/Rhythm & Percussion.jpg';
import stageActingImg from '../../images/stage acting.jpg';
import cameraActingImg from '../../images/Camera & Film Acting.jpg';
import voiceExpressionImg from '../../images/Voice & Expression.jpg';
import kidsDramaImg from '../../images/Kids Creative Drama.jpg';
import hero01Img from '../../images/hero/hero-01-mythology-dance.jpg';
import hero02Img from '../../images/hero/hero-02-stage-ensemble.jpg';
import hero03Img from '../../images/hero/hero-03-stage-felicitation.jpg';
import hero04Img from '../../images/hero/hero-04-studio-classical.jpg';
import hero05Img from '../../images/hero/hero-05-nataraja-dancers.jpg';
import hero06Img from '../../images/hero/hero-06-garland-group.jpg';
import hero07Img from '../../images/hero/hero-07-state-winners.jpg';
import hero08Img from '../../images/hero/hero-08-trophy-awards.jpg';
import hero09Img from '../../images/hero/hero-09-young-achiever.jpg';
import hero10Img from '../../images/hero/hero-10-temple-dancers.jpg';
import heroTeacherImg from '../../images/hero/hero-11-founder-rock-rajesh.jpg';

export const site = {
  name: 'Rock Rajesh Academy',
  tagline: ['Dance', 'Music', 'Acting'],
  logo: '/logo.jpg?v=2', // replace with the second logo when it arrives
  heroImage: null, // e.g. '/images/hero.jpg' – a real student performance photo
  founder: 'Rock Rajesh Dance Master',
  phone: '+91 90630 30366',
  altPhone: '+91 79893 06616',
  email: 'rockrajeshacademy@gmail.com',
  whatsapp: '919063030366',
  address: 'Head office address to be updated',
  social: { instagram: 'https://www.instagram.com/rock_rajesh_academy/', youtube: 'https://www.youtube.com/@RockRajeshAcademy', facebook: 'https://www.facebook.com/' },
};

export const heroSlides = [
  { src: hero01Img, caption: 'Mythological & Classical Stage Production', alt: 'Students dressed in classical and mythological costumes on stage' },
  { src: hero02Img, caption: 'Annual Cultural Showcase Ensemble', alt: 'Classical dancers and faculty ensemble on stage' },
  { src: hero03Img, caption: 'Stage Honours & Felicitation', alt: 'Academy students and guests receiving honours on stage' },
  { src: hero04Img, caption: 'Studio Classical Training', alt: 'Founder Rock Rajesh with classical dance students in studio' },
  { src: hero05Img, caption: 'Nataraja Grace & Tradition', alt: 'Four classical dancers performing with Nataraja backdrop' },
  { src: hero06Img, caption: 'Celebrating Student Dedication', alt: 'Rock Rajesh Dance Master with students in studio' },
  { src: hero07Img, caption: 'State-Level Trophy Winners', alt: 'Academy students holding trophies at state-level competition' },
  { src: hero08Img, caption: '2026 State Dance Awards', alt: 'Students receiving 2026 state-level dance awards and certificates' },
  { src: hero09Img, caption: 'Rising Young Stars', alt: 'Young classical dancer honoured with state competition trophy' },
  { src: hero10Img, caption: 'Sacred Temple Performances', alt: 'Classical dancers performing in front of golden temple sculpture' },
];

export const heroTeacher = {
  src: heroTeacherImg,
  name: 'Rock Rajesh Dance Master',
  role: 'Founder & Director',
  alt: 'Rock Rajesh Dance Master addressing the audience on stage',
};

export const heroAudio = {
  src: '/media/background-music.mp3',
  label: 'Academy Music',
  volume: 0.7,
};

export const tickerUpdates = [
  { text: '🎉 Grand Opening! New Branch #2 Opening Soon in Eluru – Admissions Open!', to: '/branches' },
  { text: '💃 Dance Teacher Requirement: Hiring Kuchipudi, Bharatanatyam & Western Dance Masters – Apply Now!', to: '/contact' },
  { text: '✨ Special Offer: 20% Early Bird Discount on New Batch Registrations!', to: '/register' },
  { text: '🏆 State-Level Trophy Winners – Dance, Music & Acting Training Across All Branches!', to: '/achievements' },
  { text: '🎭 New Evening & Weekend Batches Starting Soon – Book Your Trial Class!', to: '/events' },
];

export const stats = [
  { value: 5, suffix: '', label: 'Branches' },
  { value: 850, suffix: '+', label: 'Students Trained' },
  { value: 3, suffix: '', label: 'State-Level Trophies' },
  { value: 15, suffix: '+', label: 'Expert Masters' },
];

/* ---------------------------- BRANCHES ---------------------------- */
export const branches = [
  { id: 'bhimadolu', name: 'Bhimadolu', badge: 'Head of Branches', badgeIcon: 'star', highlight: 'head', address: 'Branch address to be updated', phone: '+91 90630 30366 / +91 79893 06616', timings: 'Mon – Sun · 10:00 AM – 8:00 PM', courses: ['Dance', 'Music', 'Acting'], mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rock+Rajesh+Academy+Bhimadolu+Andhra+Pradesh' },
  { id: 'dwaraka-tirumala', name: 'Dwaraka Tirumala', badge: 'Cultural Activity Branch', badgeIcon: 'award', highlight: 'cultural', address: 'Branch address to be updated', phone: '+91 90630 30366 / +91 79893 06616', timings: 'Mon – Sun · 10:00 AM – 8:00 PM', courses: ['Dance', 'Music', 'Acting'], mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rock+Rajesh+Academy+Dwaraka+Tirumala+Andhra+Pradesh' },
  { id: 'narayanapuram', name: 'Narayanapuram', address: 'Branch address to be updated', phone: '+91 90630 30366 / +91 79893 06616', timings: 'Mon – Sun · 10:00 AM – 8:00 PM', courses: ['Dance', 'Music', 'Acting'], mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rock+Rajesh+Academy+Narayanapuram+Andhra+Pradesh' },
  { id: 'gundugolunu', name: 'Gundugolunu', address: 'Branch address to be updated', phone: '+91 90630 30366 / +91 79893 06616', timings: 'Mon – Sun · 10:00 AM – 8:00 PM', courses: ['Dance', 'Music', 'Acting'], mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rock+Rajesh+Academy+Gundugolunu+Andhra+Pradesh' },
  { id: 'pulla', name: 'Pulla', address: 'Branch address to be updated', phone: '+91 90630 30366 / +91 79893 06616', timings: 'Mon – Sun · 10:00 AM – 8:00 PM', courses: ['Dance', 'Music', 'Acting'], mapUrl: 'https://www.google.com/maps/search/?api=1&query=Rock+Rajesh+Academy+Pulla+Andhra+Pradesh' },
];

/* ----------------------------- COURSES ---------------------------- */
export const courseCategories = {
  dance: {
    title: 'Dance Courses',
    eyebrow: 'Dance',
    icon: 'dance',
    image: danceImg,
    intro: 'From the timeless grace of classical forms to the energy of western styles – train with masters who bring rhythm, expression and stage presence to every class.',
    courses: [
      { name: 'Kuchipudi', image: kuchipudiImg, desc: 'The classical dance-drama tradition – footwork, mudras, abhinaya and storytelling through movement.', level: 'Beginner to Advanced', duration: '3 Years', age: '6+ years' },
      { name: 'Bharatanatyam', image: bharatanatyamImg, desc: 'Foundations of adavus, hastas and expression, building towards a complete arangetram-ready repertoire.', level: 'Beginner to Advanced', duration: '5 Years', age: '6+ years' },
      { name: 'Western Dance', image: westernDanceImg, desc: 'Hip-hop, freestyle, contemporary and film dance with a focus on stamina, rhythm and confidence.', level: 'All levels', duration: 'Flexible', age: '5+ years' },
      { name: 'Folk & Film Dance', image: folkDanceImg, desc: 'High-energy folk and cinematic choreography – perfect for annual days, festivals and competitions.', level: 'All levels', duration: 'Flexible', age: '5+ years' },
    ],
  },
  music: {
    title: 'Music Courses',
    eyebrow: 'Music',
    icon: 'music',
    image: musicImg,
    intro: 'Discover your voice and your instrument. Our music programmes cover classical foundations and contemporary performance for every age.',
    courses: [
      { name: 'Classical Vocal', image: classicalVocalImg, desc: 'Voice culture, swaras, alankaras and varnams, building a strong classical base.', level: 'Beginner to Advanced', duration: '3 Years', age: '6+ years' },
      { name: 'Light & Film Music', image: lightFilmMusicImg, desc: 'Devotional, light and film songs with stage microphone technique and performance coaching.', level: 'All levels', duration: 'Flexible', age: '6+ years' },
      { name: 'Keyboard', image: keyboardImg, desc: 'Notes, chords and songs – from first lessons to playing along with a live band.', level: 'Beginner to Advanced', duration: '2 Years', age: '7+ years' },
      { name: 'Rhythm & Percussion', image: rhythmPercussionImg, desc: 'Tabla, drums and rhythm patterns that sharpen timing for dancers and musicians alike.', level: 'Beginner to Intermediate', duration: '2 Years', age: '7+ years' },
    ],
  },
  acting: {
    title: 'Acting Courses',
    eyebrow: 'Acting',
    icon: 'mask',
    image: actingImg,
    intro: 'Build expression, confidence and screen presence. Our acting classes cover stage, camera and voice for students who dream of the spotlight.',
    courses: [
      { name: 'Stage Acting', image: stageActingImg, desc: 'Body language, expression, dialogue delivery and live performance for theatre and annual day plays.', level: 'All levels', duration: '1 Year', age: '8+ years' },
      { name: 'Camera & Film Acting', image: cameraActingImg, desc: 'Screen presence, audition practice, scene work and monologues in front of the camera.', level: 'Intermediate', duration: '1 Year', age: '12+ years' },
      { name: 'Voice & Expression', image: voiceExpressionImg, desc: 'Voice modulation, diction and emotion – the foundation of every confident performer.', level: 'Beginner', duration: '6 Months', age: '8+ years' },
      { name: 'Kids Creative Drama', image: kidsDramaImg, desc: 'Play-based drama and storytelling that builds confidence and imagination in young learners.', level: 'Beginner', duration: '6 Months', age: '5–10 years' },
    ],
  },
};

/* ----------------------------- FACULTY ---------------------------- */
export const faculty = [
  { name: 'Rock Rajesh Dance Master', role: 'Founder & Director', field: 'Dance', image: null, founder: true, bio: 'Founder and guiding force of the academy.' },
  { name: 'Master Name 01', role: 'Kuchipudi Master', field: 'Dance', image: null, bio: 'Short profile to be updated.' },
  { name: 'Master Name 02', role: 'Bharatanatyam Master', field: 'Dance', image: null, bio: 'Short profile to be updated.' },
  { name: 'Master Name 03', role: 'Western Dance Master', field: 'Dance', image: null, bio: 'Short profile to be updated.' },
  { name: 'Master Name 04', role: 'Vocal & Music Master', field: 'Music', image: null, bio: 'Short profile to be updated.' },
  { name: 'Master Name 05', role: 'Keyboard & Rhythm Master', field: 'Music', image: null, bio: 'Short profile to be updated.' },
  { name: 'Master Name 06', role: 'Acting Master', field: 'Acting', image: null, bio: 'Short profile to be updated.' },
];

/* --------------------------- ACHIEVEMENTS ------------------------- */
export const achievementHighlights = [
  { icon: 'award', value: 'South India', title: 'Competition Records' },
  { icon: 'trophy', value: '3', title: 'State-Level Participations' },
  { icon: 'medal', value: '3', title: 'State-Level Trophy Wins' },
  { icon: 'star', value: 'Hat-Trick', title: 'Hat-Trick Achievement' },
];

export const achievementRecords = [
  { year: '2025', title: 'South India Competition Record', level: 'South India', category: 'Record', location: 'Venue, City', note: 'Details and evidence to be added.', image: null },
  { year: '2026', title: 'State-Level Dance Competition – Trophy Winner', level: 'State Level', category: 'Competition', location: 'Venue, City', note: 'Details and evidence to be added.', image: null },
  { year: '2025', title: 'State-Level Dance Competition – Trophy Winner', level: 'State Level', category: 'Competition', location: 'Venue, City', note: 'Details and evidence to be added.', image: null },
  { year: '2024', title: 'State-Level Dance Competition – Trophy Winner', level: 'State Level', category: 'Competition', location: 'Venue, City', note: 'Details and evidence to be added.', image: null },
  { year: '2024', title: 'Hat-Trick Achievement', level: 'State Level', category: 'Special', location: 'Venue, City', note: 'Three consecutive state-level trophies.', image: null },
];

export const studentAchievements = [
  { student: 'Student Name 01', title: 'Best Classical Dancer', event: 'State Competition', image: null },
  { student: 'Student Name 02', title: 'First Prize – Western Dance', event: 'State Competition', image: null },
  { student: 'Student Name 03', title: 'Best Expression Award', event: 'Annual Day', image: null },
  { student: 'Student Name 04', title: 'Gold Medal – Solo Performance', event: 'South India Meet', image: null },
];

export const certificates = [
  { title: 'State-Level Participation Certificate', issuer: 'Issuing body to be added', year: '2024' },
  { title: 'State-Level Winner Certificate', issuer: 'Issuing body to be added', year: '2025' },
  { title: 'South India Competition Certificate', issuer: 'Issuing body to be added', year: '2025' },
  { title: 'Academy Excellence Badge', issuer: 'Rock Rajesh Academy', year: '2026' },
];

/* ------------------------------ GALLERY --------------------------- */
export const galleryCategories = [
  'All', 'Kuchipudi', 'Bharatanatyam', 'Western Dance', 'Music', 'Acting',
  'Competition Winners', 'Annual Day', 'Temple Performances',
];

const galleryImageMap = {
  Kuchipudi: kuchipudiImg,
  Bharatanatyam: bharatanatyamImg,
  'Western Dance': westernDanceImg,
  Music: musicImg,
  Acting: actingImg,
};

const mk = (category, n, type) => ({
  id: `${category}-${n}`,
  category,
  type, // 'photo' | 'video'
  title: `${category} – ${type === 'video' ? 'Performance Video' : 'Moment'} ${n}`,
  image: galleryImageMap[category] || null, // set to '/images/xyz.jpg' for a real photo
  video: null, // set to a YouTube/MP4 link for a real video
});

export const galleryItems = galleryCategories.slice(1).flatMap((c, i) => [
  mk(c, 1, 'photo'),
  mk(c, 2, i % 2 ? 'video' : 'photo'),
]);

/* ------------------------------ EVENTS ---------------------------- */
export const events = [
  { id: 1, title: 'Srikalahasti Temple Performance', type: 'Temple Performance', date: '2027-01-15', dateLabel: 'JAN–FEB', yearLabel: '2027', place: 'Srikalahasti Temple', desc: 'Traditional Kuchipudi and Bharatanatyam offerings by our academy students at Srikalahasti.', upcoming: true },
  { id: 2, title: 'South India Competition', type: 'Competition', date: '2027-02-15', dateLabel: 'FEB', yearLabel: '2027', place: 'Venue to be announced', desc: 'Our students represent Rock Rajesh Academy on the South India competition stage.', upcoming: true },
  { id: 3, title: 'Annual Day Celebrations', type: 'Annual Day', date: '2027-05-15', dateLabel: 'MAY', yearLabel: '2027', place: 'Main Auditorium', desc: 'A grand evening of dance, music and acting by students from all five branches.', upcoming: true },
  { id: 4, title: 'Annual Day 2026', type: 'Annual Day', date: '2026-03-22', place: 'Main Auditorium', desc: 'A memorable night of performances from every branch.', upcoming: false, sample: true },
  { id: 5, title: 'State-Level Competition 2026', type: 'Competition', date: '2026-02-10', place: 'Venue, City', desc: 'Trophy-winning performances by our students.', upcoming: false, sample: true },
];

/* --------------------------- TESTIMONIALS ------------------------- */
export const testimonials = [
  { name: 'Nagireddy Priya', role: 'Parent of Nagireddy Darshini · Bhimadolu Branch', rating: 5, text: 'My daughter has grown so much in confidence since joining. The masters are patient and the stage opportunities are wonderful.' },
  { name: 'Nagireddy Darshini', role: 'Student · Bhimadolu Branch', rating: 5, text: 'Every class pushes me to improve. Performing on a big stage for the first time was a dream come true.' },
  { name: 'Sai', role: 'Parent of Lalitha · Dwaraka Tirumala Branch', rating: 5, text: 'Discipline, culture and fun – all in one place. We love the regular updates about attendance and progress.' },
  { name: 'Lalitha', role: 'Student · Dwaraka Tirumala Branch', rating: 5, text: 'The energy in the classes is unmatched. I have made great friends and learned so many new styles.' },
  { name: 'Nagu', role: 'Parent of Jahnavi · Bhimadolu Branch', rating: 5, text: 'The academy treats every child with care. My daughter looks forward to her classes every single day.' },
  { name: 'Jahnavi', role: 'Student · Bhimadolu Branch', rating: 5, text: 'Acting and dance classes helped me overcome stage fear. I now perform with confidence in front of everyone.' },
];

export const whyUs = [
  { icon: 'user', title: 'Expert Masters', text: 'Learn from experienced masters in dance, music and acting.' },
  { icon: 'pin', title: 'Five Branches', text: 'Training centres close to home, with more branches planned.' },
  { icon: 'trophy', title: 'Competition Ready', text: 'Regular state-level and regional competition opportunities.' },
  { icon: 'award', title: 'Certified Levels', text: 'Structured levels with certificates and recognition.' },
  { icon: 'star', title: 'Stage Experience', text: 'Annual day, temple and festival performances every year.' },
  { icon: 'clock', title: 'Flexible Batches', text: 'Weekday and weekend batches for school-going students.' },
];
