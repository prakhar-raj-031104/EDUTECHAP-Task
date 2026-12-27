// The few line icons the staff screen uses, drawn on a 20 by 20 grid.
const PATHS = {
  results: 'M3 5h14M3 10h14M3 15h9',
  upload: 'M10 13V4m0 0L6.5 7.5M10 4l3.5 3.5M4 13v2.5h12V13',
  register: 'M5 3.5h10v13H5zM8 7.5h4M8 10.5h4',
  review: 'M10 6.5v4m0 3h.01M10 2.8l7.5 13H2.5z',
  audit: 'M10 6v4l2.5 2M10 3a7 7 0 1 1-6.6 4.7',
  copy: 'M7.5 7.5h8v8h-8zM4.5 12.5v-8h8',
  open: 'M8 5H5v10h10v-3M11 4h5v5M16 4l-6.5 6.5',
  check: 'M4.5 10.5l3.5 3.5 7.5-8',
  search: 'M9 15A6 6 0 1 0 9 3a6 6 0 0 0 0 12zm4.5-1.5L17 17',
  logout: 'M8 4H4.5v12H8M12 6.5l3.5 3.5-3.5 3.5M15.5 10H8',
};

export default function Icon({ name }) {
  return (
    <svg className="icon" viewBox="0 0 20 20" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={PATHS[name]} />
    </svg>
  );
}
