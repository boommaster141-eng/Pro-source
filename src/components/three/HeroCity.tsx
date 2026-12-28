/** Cinematic landing photograph with a slow push-in. The interactive 3D world is on /city. */
export function HeroCity() {
  return (
    <div className="pointer-events-none absolute inset-0 overflow-hidden" role="img" aria-label="Photograph of the Dubai skyline at night">
      <picture>
        <source media="(max-width: 800px)" srcSet="/assets/photos/dubai-hero-sm.jpg" />
        <img src="/assets/photos/dubai-hero.jpg" alt="" fetchPriority="high" className="hero-photo h-full w-full object-cover object-[47%_50%] md:object-[64%_50%]" />
      </picture>
      <span className="absolute bottom-2 right-3 text-[10px] text-white/60">Dubai · photo by Robert Bock (CC0) · not a listed property</span>
    </div>
  );
}
