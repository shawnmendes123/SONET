import { useEffect, useState } from "react";

/**
 * Atmospheric light: four very slow, heavily blurred radial fields. Their
 * colours (--a1..3) are album colours mixed into the theme's light, and
 * transition over 2.4 s between songs via registered custom properties.
 */
export function Ambient() {
  const [bloom, setBloom] = useState(false);

  useEffect(() => {
    let t: ReturnType<typeof setTimeout>;
    const on = () => {
      setBloom(true);
      clearTimeout(t);
      t = setTimeout(() => setBloom(false), 1800);
    };
    window.addEventListener("sonet:bloom", on);
    return () => {
      window.removeEventListener("sonet:bloom", on);
      clearTimeout(t);
    };
  }, []);

  return (
    <div className={`ambient ${bloom ? "bloom" : ""}`} aria-hidden>
      <div className="blob b1" />
      <div className="blob b2" />
      <div className="blob b3" />
      <div className="blob b4" />
      <div className="veil" />
    </div>
  );
}

const noise = `url("data:image/svg+xml;utf8,${encodeURIComponent(
  "<svg xmlns='http://www.w3.org/2000/svg' width='180' height='180'><filter id='n'><feTurbulence type='fractalNoise' baseFrequency='.85' numOctaves='3' stitchTiles='stitch'/><feColorMatrix type='saturate' values='0'/></filter><rect width='100%' height='100%' filter='url(#n)'/></svg>"
)}")`;

export function Grain() {
  return <div className="grain" style={{ backgroundImage: noise }} aria-hidden />;
}
