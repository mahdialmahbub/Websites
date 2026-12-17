import Link from 'next/link';
import { glue, section } from '../../engine/blockKit';
import { dateRange, joinNonEmpty, prettyUrl, safeHref } from '../../lib/format';
import { textToBullets } from '../../lib/textToBullets';

/*
 * ELEGANT (no photo in this design)
 * sidebar (left)  -> Name + title, Contact, Education, Skills, Languages
 * main (right)    -> Summary box, Work Experience, Projects, References
 * Empty field / empty section -> no block at all.
 */

const has = (value) => (Array.isArray(value) ? value.length > 0 : String(value ?? '').trim() !== '');
const hasAny = (item, keys) => keys.some((key) => has(item?.[key]));

const PATHS = {
  phone: 'M6.62 10.79c1.44 2.83 3.76 5.14 6.59 6.59l2.2-2.2c.27-.27.67-.36 1.02-.24 1.12.37 2.33.57 3.57.57.55 0 1 .45 1 1V20c0 .55-.45 1-1 1-9.39 0-17-7.61-17-17 0-.55.45-1 1-1h3.5c.55 0 1 .45 1 1 0 1.25.2 2.45.57 3.57.11.35.03.74-.25 1.02l-2.2 2.2z',
  email: 'M20 4H4c-1.1 0-2 .9-2 2v12c0 1.1.9 2 2 2h16c1.1 0 2-.9 2-2V6c0-1.1-.9-2-2-2zm0 4l-8 5-8-5V6l8 5 8-5v2z',
  pin: 'M12 2C8.13 2 5 5.13 5 9c0 5.25 7 13 7 13s7-7.75 7-13c0-3.87-3.13-7-7-7zm0 9.5c-1.38 0-2.5-1.12-2.5-2.5s1.12-2.5 2.5-2.5 2.5 1.12 2.5 2.5-1.12 2.5-2.5 2.5z',
};

function Icon({ name }) {
  if (name === 'web') {
    return (
      <svg viewBox="0 0 24 24" width="13" height="13" fill="none" stroke="currentColor" strokeWidth="2.2" aria-hidden="true">
        <circle cx="12" cy="12" r="9" />
        <ellipse cx="12" cy="12" rx="4" ry="9" />
        <path d="M3 12h18" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 24 24" width="13" height="13" fill="currentColor" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}

function Bullets({ text }) {
  return (
    <ul className="rel-bullets">
      <li>{text}</li>
    </ul>
  );
}

/** head block + one block per bullet, glued so the whole entry stays together */
function entry(id, head, ...descriptions) {
  const bullets = descriptions.flatMap((text) => textToBullets(text));
  return glue([
    { id: `${id}-head`, element: head },
    ...bullets.map((text, index) => ({ id: `${id}-b${index}`, element: <Bullets text={text} /> })),
  ]);
}

// rule = a short line above the heading (used between the sections of the left column)
const heading = (id, title, rule = false) => ({
  id,
  element: (
    <div className="rel-hwrap">
      {rule ? <div className="rel-short" /> : null}
      <h2 className={rule ? 'rel-heading rel-heading-ruled' : 'rel-heading'}>{title}</h2>
    </div>
  ),
});

/** "AMINA FAROUK" -> one word per line */
function SplitName({ name }) {
  const words = String(name ?? '').trim().split(/\s+/).filter(Boolean);
  return words.map((word, index) => (
    <span className="rel-name-word" key={index}>
      {word}
    </span>
  ));
}

// ───────── left column (sidebar) ─────────
function buildSidebar(data) {
  const p = data.personalInformation ?? {};
  const blocks = [];

  if (has(p.fullName) || has(p.professionalTitle)) {
    blocks.push({
      id: 'header',
      element: (
        <div className="rel-namebox">
          <h1 className="rel-name">
            <SplitName name={p.fullName} />
          </h1>
          {has(p.professionalTitle) ? <p className="rel-title">{p.professionalTitle}</p> : null}
        </div>
      ),
    });
  }
  // a short line goes above every heading except the very first block of the column
  const ruled = () => blocks.length > 0;

  const contact = [
    has(p.location) && { key: 'location', icon: 'pin', value: p.location },
    has(p.phone) && { key: 'phone', icon: 'phone', value: p.phone },
    has(p.email) && { key: 'email', icon: 'email', value: p.email, href: `mailto:${p.email}` },
    has(p.linkedin) && { key: 'linkedin', icon: 'web', value: prettyUrl(p.linkedin), href: safeHref(p.linkedin) },
    has(p.website) && { key: 'website', icon: 'web', value: prettyUrl(p.website), href: safeHref(p.website) },
  ].filter(Boolean);
  if (contact.length > 0) {
    blocks.push(
      ...section(heading('contact-h', 'Contact', ruled()), [
        [
          {
            id: 'contact',
            element: (
              <ul className="rel-contact">
                {contact.map(({ key, icon, value, href }) => (
                  <li key={key}>
                    <span className="rel-ico">
                      <Icon name={icon} />
                    </span>
                    {href ? (
                      <Link className="rel-link" href={href}>
                        {value}
                      </Link>
                    ) : (
                      <span>{value}</span>
                    )}
                  </li>
                ))}
              </ul>
            ),
          },
        ],
      ]),
    );
  }

  const schools = (data.education ?? []).filter((school) => hasAny(school, ['institutionName', 'degree', 'fieldOfStudy']));
  const eduBlocks = section(
    heading('education-h', 'Education', ruled()),
    schools.map((school, index) =>
      entry(
        `edu-${index}`,
        <div className="rel-edu">
          <div className="rel-edu-degree">{joinNonEmpty([school.degree, school.fieldOfStudy], ' in ') || school.institutionName}</div>
          {has(joinNonEmpty([school.degree, school.fieldOfStudy])) && has(school.institutionName) ? <div>{school.institutionName}</div> : null}
          {has(dateRange(school.startDate, school.endDate, school.currentlyStudying)) ? <div>{dateRange(school.startDate, school.endDate, school.currentlyStudying)}</div> : null}
          {has(school.gpa) ? <div>GPA {school.gpa}</div> : null}
        </div>,
        school.description,
      ),
    ),
  );
  blocks.push(...eduBlocks);

  const skills = (data.skills ?? []).filter(has);
  if (skills.length > 0) {
    blocks.push(
      ...section(heading('skills-h', 'Skills', ruled()), [
        [
          {
            id: 'skills',
            element: (
              <ul className="rel-list">
                {skills.map((skill) => (
                  <li key={skill}>{skill}</li>
                ))}
              </ul>
            ),
          },
        ],
      ]),
    );
  }

  const languages = (data.languages ?? []).filter((language) => has(language.name));
  if (languages.length > 0) {
    blocks.push(
      ...section(heading('languages-h', 'Languages', ruled()), [
        [
          {
            id: 'languages',
            element: (
              <ul className="rel-list">
                {languages.map((language) => (
                  <li key={language.id ?? language.name}>{joinNonEmpty([language.name, has(language.level) && `(${language.level})`], ' ')}</li>
                ))}
              </ul>
            ),
          },
        ],
      ]),
    );
  }

  return blocks;
}

// ───────── right column (main) ─────────
function buildMain(data) {
  const blocks = [];

  if (has(data.professionalSummary)) {
    blocks.push({ id: 'summary', element: <p className="rel-summary">{data.professionalSummary}</p> });
  }

  const jobs = (data.workExperience ?? []).filter((job) => hasAny(job, ['companyName', 'jobTitle', 'jobDescription']));
  blocks.push(
    ...section(
      heading('experience-h', 'Work Experience'),
      jobs.map((job, index) =>
        entry(
          `job-${index}`,
          <div className="rel-job">
            <div className="rel-job-title">{has(job.jobTitle) ? job.jobTitle : job.companyName}</div>
            <div className="rel-job-sub">
              {joinNonEmpty([has(job.jobTitle) ? job.companyName : '', dateRange(job.startDate, job.endDate, job.currentlyWorking), job.location, job.employeeType], ' | ')}
            </div>
          </div>,
          job.jobDescription,
        ),
      ),
    ),
  );

  const projects = (data.projects ?? []).filter((project) => hasAny(project, ['projectName', 'projectDescription']));
  blocks.push(
    ...section(
      heading('projects-h', 'Projects'),
      projects.map((project, index) => {
        const base = entry(
          `project-${index}`,
          <div className="rel-job">
            <div className="rel-job-title">{joinNonEmpty([project.projectName, project.role], ' - ')}</div>
            <div className="rel-job-sub">
              {project.projectUrl ? <Link className="rel-link" href={safeHref(project.projectUrl) ?? undefined}>{prettyUrl(project.projectUrl)}</Link> : null}
              {project.projectUrl && has(project.projectType) ? ' | ' : null}
              {has(project.projectType) ? project.projectType : null}
            </div>
          </div>,
          project.projectDescription,
          project.keyResponsibilities,
          project.keyAchievements,
        );
        const tech = (project.technologies ?? []).filter(has);
        // technologies line is the last block of the entry
        return tech.length > 0 ? glue([...base, { id: `project-${index}-tech`, element: <p className="rel-tech">Tech: {tech.join(', ')}</p> }]) : base;
      }),
    ),
  );

  const references = (data.references ?? []).filter((reference) => hasAny(reference, ['name', 'company']));
  blocks.push(
    ...section(
      heading('references-h', 'References'),
      references.map((reference, index) => [
        {
          id: `ref-${index}`,
          element: (
            <div className="rel-ref">
              <strong>{reference.name}</strong>
              <div className="rel-job-sub">{joinNonEmpty([reference.jobTitle, reference.company, reference.relationship])}</div>
              <div className="rel-job-sub">{joinNonEmpty([reference.email, reference.phone])}</div>
            </div>
          ),
        },
      ]),
    ),
  );

  return blocks;
}

export function buildBlocks(data) {
  return { sidebar: buildSidebar(data), main: buildMain(data) };
}
