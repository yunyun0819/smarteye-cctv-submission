export default function CameraMapIcon({
  x, y, rotation = 0, cameraName,
  selected = false, readonly = false,
  onMouseDown, onClick,
}) {
  return (
    <div
      style={{
        position: 'absolute',
        left: `${x}%`,
        top: `${y}%`,
        transform: 'translate(-50%, -50%)',
        cursor: readonly ? 'default' : selected ? 'grabbing' : 'grab',
        userSelect: 'none',
        zIndex: selected ? 20 : 10,
      }}
      onMouseDown={readonly ? undefined : onMouseDown}
      onClick={onClick}
    >
      <svg
        width="216"
        height="216"
        viewBox="-36 -36 72 72"
        style={{ display: 'block', transform: `rotate(${rotation}deg)`, transition: 'none' }}
      >
        {/* FOV 扇形 */}
        <path
          d="M14,0 L38,-24 A44,44 0 0,1 38,24 Z"
          fill={selected ? 'rgba(0,212,255,0.28)' : 'rgba(0,212,255,0.12)'}
          stroke={selected ? '#00d4ff' : 'rgba(0,212,255,0.35)'}
          strokeWidth="1"
        />
        {/* 카메라 몸체 */}
        <rect
          x="-15" y="-9" width="29" height="18" rx="3"
          fill={selected ? '#0c3a52' : '#1e293b'}
          stroke={selected ? '#00d4ff' : '#475569'}
          strokeWidth="1.5"
        />
        {/* 렌즈 외곽 */}
        <circle cx="5" cy="0" r="6"
          fill="#0f172a"
          stroke={selected ? '#00d4ff' : '#334155'}
          strokeWidth="1"
        />
        {/* 렌즈 내부 */}
        <circle cx="5" cy="0" r="3"
          fill={selected ? '#00d4ff' : '#3b82f6'}
        />
        {/* 선택 시 외곽 링 */}
        {selected && (
          <circle cx="0" cy="0" r="22"
            fill="none"
            stroke="#00d4ff"
            strokeWidth="1"
            strokeDasharray="4 3"
            opacity="0.5"
          />
        )}
      </svg>

      {/* 카메라 이름 라벨 */}
      <div style={{
        position: 'absolute',
        top: '100%',
        left: '50%',
        transform: 'translateX(-50%)',
        marginTop: -18,
        background: 'rgba(10,16,32,0.88)',
        border: `1px solid ${selected ? '#00d4ff' : 'rgba(71,85,105,0.6)'}`,
        borderRadius: 6,
        padding: '4px 12px',
        fontSize: 14,
        color: selected ? '#00d4ff' : '#94a3b8',
        whiteSpace: 'nowrap',
        pointerEvents: 'none',
      }}>
        {cameraName}
      </div>
    </div>
  )
}
