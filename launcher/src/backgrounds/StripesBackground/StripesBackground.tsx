import styles from "./StripesBackground.module.css";

// Largest first, so each disc covers the middle of the one before it and leaves a band.
// The radii at rest match the bands in the scene's static base, which sits underneath.
const DISCS = [
  { name: "blue", colour: "rgb(22,62,112)", radius: 800 },
  { name: "plum", colour: "rgb(92,26,44)", radius: 730 },
  { name: "red", colour: "rgb(150,36,24)", radius: 660 },
  { name: "orange", colour: "rgb(172,74,24)", radius: 591 },
  { name: "gold", colour: "rgb(168,122,22)", radius: 521 },
  { name: "centre", colour: "rgb(20,16,13)", radius: 459 },
] as const;
const SWELL_SECONDS = 7;
const STAGGER_SECONDS = 1.3;
// The keyframes grow each disc to this size, so its edge is never stretched past its raster.
const FULL_SCALE = 1.07;

export const StripesBackground = ({ speed }: { speed: number }) => (
  <>
    {DISCS.map((disc, index) => {
      const size = disc.radius * 2 * FULL_SCALE;
      return (
        <div
          key={disc.name}
          class={styles.disc}
          data-background-stripe={disc.name}
          style={{
            width: size,
            height: size,
            marginTop: -size / 2,
            marginLeft: -size / 2,
            background: disc.colour,
            animationDuration: SWELL_SECONDS / speed + "s",
            animationDelay: ((index - DISCS.length) * STAGGER_SECONDS) / speed + "s",
          }}
        />
      );
    })}
  </>
);
