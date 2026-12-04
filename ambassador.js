const ambassadorVideos = document.querySelectorAll('.ambassador-film-video[data-src]');

function playAmbassadorVideo(video) {
  if (!video.src) {
    video.src = video.dataset.src;
    video.load();
  }

  const playAttempt = video.play();
  if (playAttempt && typeof playAttempt.catch === 'function') {
    playAttempt.catch(error => {
      if (error.name !== 'NotAllowedError' && error.name !== 'AbortError') {
        console.error('Unable to play an Ambassador program video.', error);
      }
    });
  }
}

if ('IntersectionObserver' in window) {
  const videoObserver = new IntersectionObserver(entries => {
    entries.forEach(entry => {
      if (entry.isIntersecting) playAmbassadorVideo(entry.target);
      else entry.target.pause();
    });
  }, { rootMargin: '40px', threshold: 0.15 });

  ambassadorVideos.forEach(video => videoObserver.observe(video));
} else {
  ambassadorVideos.forEach(playAmbassadorVideo);
}
