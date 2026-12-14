import { Routes, Route } from 'react-router-dom';
import Layout from './components/Layout.jsx';
import Home from './pages/Home.jsx';
import About from './pages/About.jsx';
import Founder from './pages/Founder.jsx';
import Courses from './pages/Courses.jsx';
import Branches from './pages/Branches.jsx';
import Register from './pages/Register.jsx';
import Login from './pages/Login.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Achievements from './pages/Achievements.jsx';
import Gallery from './pages/Gallery.jsx';
import Events from './pages/Events.jsx';
import Faculty from './pages/Faculty.jsx';
import Testimonials from './pages/Testimonials.jsx';
import Contact from './pages/Contact.jsx';
import NotFound from './pages/NotFound.jsx';

export default function App() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="about" element={<About />} />
        <Route path="founder" element={<Founder />} />
        <Route path="courses/dance" element={<Courses category="dance" />} />
        <Route path="courses/music" element={<Courses category="music" />} />
        <Route path="courses/acting" element={<Courses category="acting" />} />
        <Route path="courses/karate" element={<Courses category="karate" />} />
        <Route path="branches" element={<Branches />} />
        <Route path="register" element={<Register />} />
        <Route path="login" element={<Login />} />
        <Route path="portal" element={<Dashboard />} />
        <Route path="achievements" element={<Achievements />} />
        <Route path="gallery" element={<Gallery />} />
        <Route path="events" element={<Events />} />
        <Route path="faculty" element={<Faculty />} />
        <Route path="testimonials" element={<Testimonials />} />
        <Route path="contact" element={<Contact />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}
