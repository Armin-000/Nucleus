import * as THREE from 'three';
import { MODEL_COLORS } from '../../engine/ModelColors';
import { useViewerStore } from '../../state/viewerStore';

export function ColorSelector() {
  const selected = useViewerStore(state => state.color);
  const setColor = useViewerStore(state => state.setColor);
  return <fieldset className="variant-group color-group">
    <legend>Color</legend>
    <div className="color-options">
      {MODEL_COLORS.map(option => <button type="button" className="color-option" key={option.id}
        data-color={option.id} aria-pressed={selected === option.id} onClick={() => setColor(option.id)}>
        <span className="color-swatch" aria-hidden="true" style={{ backgroundColor: `#${new THREE.Color(option.rgb[0], option.rgb[1], option.rgb[2]).getHexString(THREE.SRGBColorSpace)}` }}>
          {selected === option.id && <svg viewBox="0 0 24 24"><path d="m6 12 4 4 8-8"/></svg>}
        </span>
        <span>{option.label}</span>
      </button>)}
    </div>
  </fieldset>;
}
