import { courseCategories } from '../data/siteData.js';

const allCatalogCourses = Object.values(courseCategories).flatMap((cat) =>
  cat.courses.map((c) => ({ ...c, categoryIcon: cat.icon, fallbackImage: cat.homeImage || cat.image }))
);

function findCourseImage(courseName) {
  const lower = String(courseName || '').toLowerCase();
  const exact = allCatalogCourses.find((c) => c.name.toLowerCase() === lower);
  if (exact) return exact.image || exact.fallbackImage;
  if (lower.includes('folk')) {
    return allCatalogCourses.find((c) => c.name.toLowerCase().includes('folk'))?.image;
  }
  if (lower.includes('keyboard') || lower.includes('rhythm')) {
    return allCatalogCourses.find((c) => c.name.toLowerCase().includes('keyboard'))?.image;
  }
  if (lower.includes('acting')) {
    return allCatalogCourses.find((c) => c.name.toLowerCase().includes('stage acting'))?.image;
  }
  if (lower.includes('karate')) {
    return allCatalogCourses.find((c) => c.name.toLowerCase().includes('karate'))?.image;
  }
  return allCatalogCourses[0]?.image || null;
}

export const COURSE_CARDS = [
  'Bharatanatyam',
  'Kuchipudi',
  'Folk Dance',
  'Western Dance',
  'Kolahalam',
  'Classical Vocal',
  'Keyboard & Rhythm',
  'Stage & Film Acting',
  'Shotokan Karate',
].map((name) => ({
  name,
  image: findCourseImage(name),
}));

export default function CoursePickerGrid({ selected = [], onToggle }) {
  return (
    <div className="adm-course-grid" role="group" aria-label="Course selection">
      {COURSE_CARDS.map((course) => {
        const isChecked = selected.includes(course.name);
        return (
          <label
            key={course.name}
            className={`adm-course-btn ${isChecked ? 'checked' : ''}`}
          >
            <input
              type="checkbox"
              checked={isChecked}
              onChange={() => onToggle(course.name)}
            />
            {course.image && (
              <img
                src={course.image}
                alt={course.name}
                className="adm-course-thumb"
                loading="lazy"
              />
            )}
            <span className="adm-course-name">{course.name}</span>
          </label>
        );
      })}
    </div>
  );
}
