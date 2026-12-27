// Isometric desk schematic. The dimension label comes from the selected inspection.
export default function Desk({ width }: { width: string }) {
  const parts = [
    [107, 33],
    [228, 85],
    [50, 63],
    [168, 115],
  ];
  return (
    <svg className="desk" viewBox="0 0 286 214" role="img" aria-label={'Desk width ' + width}>
      <defs>
        <linearGradient id="surface" x1="0" y1="0" x2=".8" y2="1">
          <stop stopColor="#ffffff" />
          <stop offset="1" stopColor="#cbede1" />
        </linearGradient>
        <linearGradient id="shade">
          <stop stopColor="#97cabb" />
          <stop offset="1" stopColor="#71b29f" />
        </linearGradient>
      </defs>
      <path d="M31 129 103 99 252 154 173 190Z" fill="#5c9984" opacity=".12" />
      <g fill="none" stroke="#7fb7a7" strokeWidth=".9" strokeDasharray="3 4">
        <path d="M28 66V154M107 23V113M251 81V172M171 126V197" />
      </g>
      <g stroke="#256957" strokeWidth="1.45" strokeLinejoin="round">
        {parts.map(([x, y], i) => (
          <g transform={'translate(' + x + ' ' + y + ')'} key={i}>
            <path d="M-6 1v64l7 3 6-3V1Z" fill="#e4f5ee" />
            <path d="M1 2v66l6-3V1Z" fill="#72af9c" />
            <path d="m-6 60 7 3 6-3v5l-6 3-7-3Z" fill="#296d59" />
          </g>
        ))}
        <path d="m107 43 111 46v28L107 70Z" fill="url(#shade)" />
        <path d="m55 74 108 45v9L55 82Z" fill="#9acebf" />
        <path d="m175 120 49-27v9l-49 27Z" fill="#67ac98" />
        <path d="m30 61 83-40 138 58v8l-80 42L30 69Z" fill="#b8e4d4" />
        <path d="m171 121 80-42v8l-80 42Z" fill="#68ac94" />
        <path d="m30 61 83-40 138 58-80 42Z" fill="url(#surface)" />
        <path d="m36 64 135 57" stroke="#529c82" strokeWidth="1" />
        <ellipse cx="120" cy="37" rx="7.5" ry="3.3" fill="#a2d4c2" />
        <path d="m116 37 7 1.4" strokeWidth="1" />
      </g>
      <g stroke="#2a7864" strokeWidth="1.1" fill="none">
        <path d="m43 140-21 10m132 35-21 10M27 147l112 45" />
        <path d="m28 152-2-9m114 54-2-9" strokeWidth="1.8" />
      </g>
      <g transform="translate(82 169) rotate(22)">
        <rect x="-34" y="-11" width="68" height="21" rx="6" fill="#e3f3ef" />
        <text y="5" fontSize="14" fontWeight="700" textAnchor="middle" fill="#1c6652">
          {width}
        </text>
      </g>
    </svg>
  );
}
