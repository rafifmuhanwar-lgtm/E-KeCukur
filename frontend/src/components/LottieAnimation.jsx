import React, { useEffect, useRef } from 'react';
import lottie from 'lottie-web';

export default function LottieAnimation({
  animationData,
  loop = true,
  autoplay = true,
  className = '',
  style = undefined
}) {
  const containerRef = useRef(null);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || !animationData) return undefined;

    const anim = lottie.loadAnimation({
      container: el,
      renderer: 'svg',
      loop,
      autoplay,
      animationData
    });

    return () => {
      anim.destroy();
    };
  }, [animationData, loop, autoplay]);

  return <div ref={containerRef} className={className} style={style} aria-hidden="true" />;
}
