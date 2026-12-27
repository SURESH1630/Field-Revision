import Desk from './Desk';
import type { Kind } from './model';

export default function Equipment({ kind, width }: { kind: Kind; width: string }) {
  if (kind === 'Desk') return <Desk width={width} />;
  const tall = kind === 'Cabinet';
  return (
    <svg viewBox="0 0 286 214" className="desk" role="img" aria-label={kind + ' width ' + width}>
      <defs>
        <linearGradient id="front" x1="0" y1="0" x2="1" y2="1">
          <stop stopColor="#f0fffa" />
          <stop offset="1" stopColor="#a2ddc6" />
        </linearGradient>
      </defs>
      <g
        stroke="#226a58"
        strokeWidth="1.4"
        strokeLinejoin="round"
        transform={tall ? 'translate(44 1)' : 'translate(12 26)'}
      >
        <path
          fill="#2d735e"
          opacity=".12"
          stroke="none"
          d={tall ? 'M10 144 66 117 179 153 128 181Z' : 'M8 112 80 77 250 117 177 162Z'}
        />
        {tall ? (
          <>
            <path d="M28 32 84 9 178 41 124 66Z" fill="#e8fcf3" />
            <path d="M124 66 178 41V146L124 173Z" fill="#66b197" />
            <path d="M28 32 124 66V173L28 139Z" fill="url(#front)" />
            <path d="M76 49V156M33 39 119 69V166L33 136Z" fill="none" />
            <path d="M68 90V104M84 96V110" strokeWidth="3" strokeLinecap="round" />
            <path d="M27 148 124 183M27 144V152M124 179V187" fill="none" />
          </>
        ) : (
          <>
            <path
              d="M25 42V113L36 117V44M174 84V155L186 151V82M227 57V123L238 119V53M81 24V90L91 94V35"
              fill="#82c6ac"
            />
            <path d="M41 100 88 77 223 113 176 139Z" fill="#bbebd9" />
            <path d="M41 100V107L176 147 223 121V113L176 139Z" fill="#73b69e" />
            <path d="M17 37 82 6 248 50 181 84Z" fill="url(#front)" />
            <path d="M17 37V48L181 95 248 61V50L181 84Z" fill="#95d5ba" />
            <path
              d="M181 84V95M46 59V75L157 106V88M101 73V90M64 69L78 73M121 84L134 88"
              fill="none"
            />
            <path d="M23 126 171 166M23 122V130M171 162V170" />
          </>
        )}
      </g>
      <text
        fill="#185e4c"
        textAnchor="middle"
        fontWeight="700"
        fontSize="14"
        x={tall ? 118 : 108}
        y={tall ? 187 : 192}
        transform={tall ? 'rotate(19 118 187)' : 'rotate(15 108 192)'}
      >
        {width}
      </text>
    </svg>
  );
}
