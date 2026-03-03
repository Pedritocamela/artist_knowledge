// Artist Knowledge - Script principal
// jQuery + AJAX + Web Audio API (Vinyl Pro engine)

$(document).ready(function () {

    const API_URL = 'php/datos.php';
    const CARD_COLORS = ['orange', 'yellow', 'pink', 'blue', 'green', 'purple', 'cyan', 'red'];

    var allArtists = [];

    // ── Web Audio API state (basado en Vinyl Pro) ──
    var audioState = {
        tracks: [],         // { id, nombre, slug, buffer }
        currentIndex: -1,
        isPlaying: false,
        isScratch: false,
        playPosition: 0,
        baseRate: 1.0,
        scratchRate: 0,
        lastAngle: 0,
        lastMoveTime: 0,
        turntableAngle: 0
    };

    var ctx, processor, gainNode, currentBuffer;
    var BUFFER_SIZE = 2048;

    // ── Elementos del vinyl player ──
    var $player = $('#vinyl-player');
    var turntableEl = document.getElementById('vp-turntable');
    var tonearmEl = document.getElementById('vp-tonearm');

    // ── Inicializar Web Audio API ──
    function initAudio() {
        if (ctx) return;
        ctx = new (window.AudioContext || window.webkitAudioContext)();
        processor = ctx.createScriptProcessor(BUFFER_SIZE, 2, 2);
        gainNode = ctx.createGain();
        gainNode.gain.value = parseFloat($('#vp-volume').val());
        processor.connect(gainNode);
        gainNode.connect(ctx.destination);

        // ScriptProcessor: genera audio sample a sample
        processor.onaudioprocess = function (e) {
            var outL = e.outputBuffer.getChannelData(0);
            var outR = e.outputBuffer.getChannelData(1);

            if (!currentBuffer || !audioState.isPlaying) {
                for (var i = 0; i < outL.length; i++) { outL[i] = 0; outR[i] = 0; }
                return;
            }

            var bufL = currentBuffer.getChannelData(0);
            var bufR = currentBuffer.numberOfChannels > 1 ? currentBuffer.getChannelData(1) : bufL;
            var len = currentBuffer.length;
            var rate = audioState.isScratch ? audioState.scratchRate : audioState.baseRate;

            for (var i = 0; i < outL.length; i++) {
                var pos = audioState.playPosition;
                if (pos >= 0 && pos < len - 1) {
                    var idx = Math.floor(pos);
                    var frac = pos - idx;
                    var next = Math.min(idx + 1, len - 1);
                    outL[i] = bufL[idx] + (bufL[next] - bufL[idx]) * frac;
                    outR[i] = bufR[idx] + (bufR[next] - bufR[idx]) * frac;
                } else {
                    outL[i] = 0;
                    outR[i] = 0;
                }
                audioState.playPosition += rate;
            }

            // Final de pista
            if (audioState.playPosition >= len) {
                audioState.playPosition = len;
                if (!audioState.isScratch) onTrackEnd();
            }
            if (audioState.playPosition < 0) audioState.playPosition = 0;
        };
    }

    // ── Utilidades ──
    function formatTime(s) {
        if (isNaN(s) || s < 0) return '0:00';
        var m = Math.floor(s / 60);
        var sec = Math.floor(s % 60);
        return m + ':' + (sec < 10 ? '0' : '') + sec;
    }

    function getAngle(e, el) {
        var rect = el.getBoundingClientRect();
        var cx = rect.left + rect.width / 2;
        var cy = rect.top + rect.height / 2;
        var x = (e.touches ? e.touches[0].clientX : e.clientX) - cx;
        var y = (e.touches ? e.touches[0].clientY : e.clientY) - cy;
        return Math.atan2(y, x) * (180 / Math.PI);
    }

    function currentTimeSec() {
        if (!currentBuffer) return 0;
        return audioState.playPosition / currentBuffer.sampleRate;
    }

    function totalTimeSec() {
        if (!currentBuffer) return 0;
        return currentBuffer.length / currentBuffer.sampleRate;
    }

    function getInitials(nombre) {
        if (!nombre) return '?';
        return nombre.split(' ').map(function (w) { return w.charAt(0); }).slice(0, 2).join('').toUpperCase();
    }

    // ── Reproducir artista ──
    function playArtist(artista) {
        initAudio();
        if (ctx.state === 'suspended') ctx.resume();

        var audioUrl = artista.audio_url || '';

        // Actualizar UI del widget
        $('#vp-title').text(artista.nombre);
        $('#vp-artist').text(artista.genero + ' · ' + artista.pais);

        // Imagen en el label del disco
        if (artista.imagen) {
            $('#vp-label').html('<img src="' + artista.imagen + '" alt="' + artista.nombre + '">');
        } else {
            $('#vp-label').html(getInitials(artista.nombre));
        }

        // Mostrar el widget
        $player.addClass('vinyl-player--visible');

        // Highlight de la tarjeta
        highlightNowPlaying(artista.id);

        // Sin audio disponible
        if (!audioUrl) {
            $('#vp-artist').text('Sin audio disponible');
            return;
        }

        // Verificar si ya tenemos este track en cache
        var cachedIndex = audioState.tracks.findIndex(function (t) { return t.id == artista.id; });
        if (cachedIndex !== -1) {
            loadTrack(cachedIndex);
            play();
            return;
        }

        // Fetch del audio
        $('#vp-artist').text('Cargando audio...');

        fetch(audioUrl)
            .then(function (response) {
                if (!response.ok) throw new Error('No audio');
                return response.arrayBuffer();
            })
            .then(function (arrayBuffer) {
                return ctx.decodeAudioData(arrayBuffer);
            })
            .then(function (buffer) {
                audioState.tracks.push({
                    id: artista.id,
                    nombre: artista.nombre,
                    imagen: artista.imagen,
                    genero: artista.genero,
                    pais: artista.pais,
                    buffer: buffer
                });
                loadTrack(audioState.tracks.length - 1);
                play();
                $('#vp-artist').text(artista.genero + ' · ' + artista.pais);
            })
            .catch(function () {
                $('#vp-artist').text('Sin audio disponible');
                tonearmEl.classList.remove('vinyl-player__tonearm--active');
            });
    }

    function loadTrack(index) {
        if (index < 0 || index >= audioState.tracks.length) return;
        audioState.currentIndex = index;
        var track = audioState.tracks[index];
        currentBuffer = track.buffer;
        audioState.playPosition = 0;
        $('#vp-title').text(track.nombre);
        $('#vp-artist').text(track.genero + ' · ' + track.pais);
        if (track.imagen) {
            $('#vp-label').html('<img src="' + track.imagen + '" alt="' + track.nombre + '">');
        } else {
            $('#vp-label').html(getInitials(track.nombre));
        }
        highlightNowPlaying(track.id);
    }

    function onTrackEnd() {
        if (audioState.currentIndex < audioState.tracks.length - 1) {
            loadTrack(audioState.currentIndex + 1);
        } else {
            pause();
        }
    }

    // ── Play / Pause ──
    function play() {
        if (audioState.tracks.length === 0) return;
        initAudio();
        if (ctx.state === 'suspended') ctx.resume();
        if (audioState.currentIndex === -1) loadTrack(0);
        audioState.isPlaying = true;
        $('#vp-play-icon').html('<rect x="4" y="3" width="4" height="14"/><rect x="12" y="3" width="4" height="14"/>');
        tonearmEl.classList.add('vinyl-player__tonearm--active');
    }

    function pause() {
        audioState.isPlaying = false;
        $('#vp-play-icon').html('<polygon points="5,3 17,10 5,17"/>');
        tonearmEl.classList.remove('vinyl-player__tonearm--active');
    }

    function togglePlay() { audioState.isPlaying ? pause() : play(); }

    // ── Highlight tarjeta que suena ──
    function highlightNowPlaying(id) {
        $('.card').removeClass('card--now-playing');
        $('.card[data-id="' + id + '"]').addClass('card--now-playing');
    }

    // ── UI update loop ──
    function updateUI() {
        var total = totalTimeSec();
        var cur = currentTimeSec();
        if (total > 0) {
            $('#vp-progress-fill').css('width', ((cur / total) * 100) + '%');
        }
        $('#vp-current').text(formatTime(cur));
        $('#vp-total').text(formatTime(total));

        // Girar el disco
        if (audioState.isPlaying && !audioState.isScratch && currentBuffer) {
            audioState.turntableAngle += audioState.baseRate * 2;
            turntableEl.style.transform = 'rotate(' + audioState.turntableAngle + 'deg)';
        }

        requestAnimationFrame(updateUI);
    }
    updateUI();

    // ── Scratch del vinilo ──
    turntableEl.addEventListener('mousedown', startScratch);
    turntableEl.addEventListener('touchstart', startScratch, { passive: false });

    function startScratch(e) {
        if (audioState.tracks.length === 0) return;
        initAudio();
        if (ctx.state === 'suspended') ctx.resume();
        e.preventDefault();

        audioState.isScratch = true;
        audioState.scratchRate = 0;
        audioState.lastAngle = getAngle(e, turntableEl);
        audioState.lastMoveTime = performance.now();
        turntableEl.classList.add('scratching');

        document.addEventListener('mousemove', onScratch);
        document.addEventListener('mouseup', endScratch);
        document.addEventListener('touchmove', onScratch, { passive: false });
        document.addEventListener('touchend', endScratch);
    }

    function onScratch(e) {
        if (!audioState.isScratch) return;
        e.preventDefault();

        var now = performance.now();
        var angle = getAngle(e, turntableEl);
        var delta = angle - audioState.lastAngle;
        var dt = now - audioState.lastMoveTime;

        if (delta > 180) delta -= 360;
        if (delta < -180) delta += 360;

        if (dt > 0) {
            var velocity = (delta / dt) * 1000;
            audioState.scratchRate = (velocity / 360) * audioState.baseRate * 3;
        }

        audioState.turntableAngle += delta;
        turntableEl.style.transform = 'rotate(' + audioState.turntableAngle + 'deg)';

        audioState.lastAngle = angle;
        audioState.lastMoveTime = now;
    }

    function endScratch() {
        if (!audioState.isScratch) return;
        audioState.isScratch = false;
        audioState.scratchRate = 0;
        turntableEl.classList.remove('scratching');

        document.removeEventListener('mousemove', onScratch);
        document.removeEventListener('mouseup', endScratch);
        document.removeEventListener('touchmove', onScratch);
        document.removeEventListener('touchend', endScratch);
    }

    // ── Loader ──
    function showLoader() {
        $('#loader').addClass('loader--visible');
        $('#artists-container').hide();
        $('#empty-state').hide();
    }

    function hideLoader() {
        $('#loader').removeClass('loader--visible');
        $('#artists-container').show();
    }

    // ── Crear tarjeta ──
    function createCard(artista, index) {
        var colorClass = CARD_COLORS[index % CARD_COLORS.length];

        var $card = $('<article>')
            .addClass('card card--' + colorClass)
            .attr('data-id', artista.id)
            .attr('data-genre', (artista.genero || '').toLowerCase());

        var $imageWrap = $('<div>').addClass('card__image-wrap');

        if (artista.imagen && artista.imagen !== '') {
            var $img = $('<img>')
                .addClass('card__image')
                .attr('alt', artista.nombre)
                .attr('loading', 'lazy');

            $img.on('error', function () {
                $(this).replaceWith(
                    $('<div>').addClass('card__image-placeholder').text(getInitials(artista.nombre))
                );
            });

            $img.attr('src', artista.imagen);
            $imageWrap.append($img);
        } else {
            $imageWrap.append(
                $('<div>').addClass('card__image-placeholder').text(getInitials(artista.nombre))
            );
        }

        $card.append($imageWrap);

        var $body = $('<div>').addClass('card__body');
        $body.append($('<h3>').addClass('card__name').text(artista.nombre));
        $body.append($('<span>').addClass('card__genre').text(artista.genero));
        $body.append($('<p>').addClass('card__meta').text(artista.pais + ' · ' + (artista.anio || 'N/A')));

        if (artista.tags && artista.tags.length > 0) {
            var $tags = $('<div>').addClass('card__tags');
            artista.tags.forEach(function (tag) {
                if (tag && tag.trim() !== '') {
                    $tags.append($('<span>').addClass('card__tag').text(tag));
                }
            });
            $body.append($tags);
        }

        // Botón "CONOCER" (abre el detalle)
        $body.append(
            $('<button>').addClass('card__btn').text('CONOCER').attr('data-id', artista.id)
        );

        $card.append($body);
        return $card;
    }

    // ── Renderizar artistas ──
    function renderArtists(artistas) {
        var $grid = $('#artists-grid');
        $grid.empty();

        if (artistas.length === 0) {
            $('#artists-container').hide();
            $('#empty-state').show();
            return;
        }

        $('#empty-state').hide();
        $('#artists-container').show();

        artistas.forEach(function (artista, i) {
            $grid.append(createCard(artista, i));
        });

        // Re-highlight si hay algo sonando
        if (audioState.currentIndex >= 0) {
            var track = audioState.tracks[audioState.currentIndex];
            if (track) highlightNowPlaying(track.id);
        }
    }

    // ── AJAX: Artistas destacados ($.ajax) ──
    function loadFeatured() {
        showLoader();
        $.ajax({
            url: API_URL,
            type: 'GET',
            data: { action: 'featured' },
            dataType: 'json',
            success: function (response) {
                hideLoader();
                if (response.status === 'ok' && response.data) {
                    allArtists = response.data;
                    renderArtists(allArtists);
                } else {
                    renderArtists([]);
                }
            },
            error: function (xhr, status, error) {
                hideLoader();
                console.error('Error AJAX (featured):', status, error);
                renderArtists([]);
            }
        });
    }

    // ── AJAX: Buscar artistas ($.getJSON) ──
    function searchArtists(query) {
        if (!query || query.trim() === '') { loadFeatured(); return; }
        showLoader();
        $.getJSON(API_URL, { action: 'search', q: query })
            .done(function (response) {
                hideLoader();
                if (response.status === 'ok' && response.data) {
                    renderArtists(response.data);
                } else {
                    renderArtists([]);
                }
            })
            .fail(function (xhr, status, error) {
                hideLoader();
                console.error('Error AJAX (search):', status, error);
                renderArtists([]);
            });
    }

    // ── AJAX: Detalle de artista ($.get) ──
    function loadArtistDetail(id) {
        var localArtist = allArtists.find(function (a) { return a.id == id; });
        if (localArtist) { showDetail(localArtist); return; }

        $.get(API_URL, { action: 'detail', id: id }, function (response) {
            if (response.status === 'ok' && response.data) showDetail(response.data);
        }, 'json').fail(function () {
            console.error('Error al cargar detalle');
        });
    }

    // ── Mostrar detalle en modal ──
    function showDetail(artista) {
        var $body = $('#modal-body');
        $body.empty();
        var color = CARD_COLORS[Math.floor(Math.random() * CARD_COLORS.length)];

        // Banner con clip-path ellipse
        var $banner = $('<div>').addClass('detail__banner');
        var bannerSrc = artista.banner || artista.imagen;

        if (bannerSrc && bannerSrc !== '') {
            var $bannerImg = $('<img>').addClass('detail__banner-img').attr('alt', artista.nombre);
            $bannerImg.on('error', function () {
                $(this).replaceWith(
                    $('<div>').addClass('detail__banner-placeholder')
                        .css('background', 'var(--accent-' + color + ')').text(getInitials(artista.nombre))
                );
            });
            $bannerImg.attr('src', bannerSrc);
            $banner.append($bannerImg);
        } else {
            $banner.append(
                $('<div>').addClass('detail__banner-placeholder')
                    .css('background', 'var(--accent-' + color + ')').text(getInitials(artista.nombre))
            );
        }
        $body.append($banner);

        var $info = $('<div>').addClass('detail__info');
        $info.append($('<h2>').addClass('detail__name').text(artista.nombre));

        var $meta = $('<div>').addClass('detail__meta');
        $meta.append($('<span>').addClass('detail__meta-item detail__meta-item--genre').text(artista.genero));
        $meta.append($('<span>').addClass('detail__meta-item detail__meta-item--country').text(artista.pais));
        if (artista.anio) $meta.append($('<span>').addClass('detail__meta-item').text('Desde ' + artista.anio));
        $info.append($meta);

        if (artista.bio) {
            $info.append($('<h3>').addClass('detail__section-title').text('BIOGRAFÍA'));
            $info.append($('<p>').addClass('detail__bio').text(artista.bio));
        }

        if (artista.albums && artista.albums.length > 0) {
            $info.append($('<h3>').addClass('detail__section-title').text('DISCOGRAFÍA'));
            var $albums = $('<div>').addClass('detail__albums');

            artista.albums.forEach(function (album) {
                var $album = $('<div>').addClass('detail__album');

                if (album.imagen && album.imagen !== '') {
                    var $cover = $('<img>').addClass('detail__album-cover').attr('alt', album.titulo);
                    $cover.on('error', function () {
                        $(this).replaceWith(
                            $('<div>').addClass('detail__album-cover detail__album-cover--placeholder').html('&#9835;')
                        );
                    });
                    $cover.attr('src', album.imagen);
                    $album.append($cover);
                } else {
                    $album.append($('<div>').addClass('detail__album-cover detail__album-cover--placeholder').html('&#9835;'));
                }

                var $albumInfo = $('<div>').addClass('detail__album-info');
                $albumInfo.append($('<p>').addClass('detail__album-title').text(album.titulo));
                $albumInfo.append($('<p>').addClass('detail__album-year').text(album.anio || ''));
                $album.append($albumInfo);
                $albums.append($album);
            });

            $info.append($albums);
        }

        if (artista.fuente === 'theaudiodb') {
            $info.append($('<p>').css({ 'font-size': '0.7rem', 'color': '#999', 'margin-top': '1.5rem' }).text('Datos obtenidos de TheAudioDB'));
        }

        $body.append($info);
        $('#modal').addClass('modal--visible');
        $('body').css('overflow', 'hidden');
    }

    function closeModal() {
        $('#modal').removeClass('modal--visible');
        $('body').css('overflow', '');
    }

    // ── Filtrar por género ──
    function filterByGenre(genre) {
        if (genre === 'todos') { renderArtists(allArtists); return; }

        var genreMap = {
            'electronic': ['electronic', 'electrónica', 'electropop', 'house', 'synthpop', 'french touch'],
            'rock': ['rock', 'alternative rock', 'indie rock', 'indie', 'psychedelic rock', 'art rock', 'garage rock', 'post-punk'],
            'hip-hop': ['hip hop', 'hip-hop', 'rap', 'trap', 'r&b'],
            'pop': ['pop', 'art pop', 'electropop', 'dark pop', 'indie pop'],
            'reggaeton': ['reggaeton', 'latin trap', 'urbano', 'latin']
        };

        var keywords = genreMap[genre] || [genre];
        var filtered = allArtists.filter(function (a) {
            var artistGenre = (a.genero || '').toLowerCase();
            var artistTags = (a.tags || []).map(function (t) { return t.toLowerCase(); });
            return keywords.some(function (kw) {
                return artistGenre.indexOf(kw) !== -1 ||
                    artistTags.some(function (tag) { return tag.indexOf(kw) !== -1; });
            });
        });
        renderArtists(filtered);
    }

    // ── Eventos ──

    // Buscador
    $('#search-btn').on('click', function () { searchArtists($('#search-input').val().trim()); });
    $('#search-input').on('keypress', function (e) {
        if (e.which === 13) searchArtists($(this).val().trim());
    });

    // Click en botón "CONOCER" → abre modal
    $('#artists-grid').on('click', '.card__btn', function (e) {
        e.stopPropagation();
        loadArtistDetail($(this).attr('data-id'));
    });

    // Click en tarjeta → reproduce canción
    $('#artists-grid').on('click', '.card', function (e) {
        if ($(e.target).closest('.card__btn').length) return;
        var id = $(this).attr('data-id');
        var artista = allArtists.find(function (a) { return a.id == id; });
        if (artista) playArtist(artista);
    });

    // Hover en tarjetas (clip-path via jQuery)
    $('#artists-grid').on('mouseenter', '.card', function () {
        $(this).find('.card__image-wrap').css('clip-path', 'polygon(0 0, 100% 0, 100% 100%, 0 100%)');
    });
    $('#artists-grid').on('mouseleave', '.card', function () {
        $(this).find('.card__image-wrap').css('clip-path', 'polygon(0 0, 100% 0, 100% 85%, 0 100%)');
    });

    // Filtros
    $('.filters__btn').on('click', function () {
        $('.filters__btn').removeClass('filters__btn--active');
        $(this).addClass('filters__btn--active');
        filterByGenre($(this).attr('data-genre'));
    });

    // Modal
    $('#modal-close, #modal-overlay').on('click', closeModal);

    // Reset
    $('#reset-btn').on('click', function () {
        $('#search-input').val('');
        $('.filters__btn').removeClass('filters__btn--active');
        $('.filters__btn[data-genre="todos"]').addClass('filters__btn--active');
        loadFeatured();
    });

    // Cerrar player
    $('#vp-close').on('click', function () {
        pause();
        $player.removeClass('vinyl-player--visible');
        $('.card').removeClass('card--now-playing');
    });

    // Player controles
    $('#vp-play').on('click', togglePlay);
    $('#vp-prev').on('click', function () {
        if (audioState.currentIndex > 0) { loadTrack(audioState.currentIndex - 1); play(); }
    });
    $('#vp-next').on('click', function () {
        if (audioState.currentIndex < audioState.tracks.length - 1) { loadTrack(audioState.currentIndex + 1); play(); }
    });
    $('#vp-rewind').on('click', function () {
        if (!currentBuffer) return;
        audioState.playPosition = Math.max(0, audioState.playPosition - currentBuffer.sampleRate * 5);
    });
    $('#vp-forward').on('click', function () {
        if (!currentBuffer) return;
        audioState.playPosition = Math.min(currentBuffer.length, audioState.playPosition + currentBuffer.sampleRate * 5);
    });

    // Volumen
    $('#vp-volume').on('input', function () {
        if (gainNode) gainNode.gain.value = parseFloat($(this).val());
    });

    // Progress bar seek
    $('#vp-progress').on('click', function (e) {
        if (!currentBuffer) return;
        var rect = this.getBoundingClientRect();
        var pct = (e.clientX - rect.left) / rect.width;
        audioState.playPosition = Math.floor(pct * currentBuffer.length);
    });

    // Teclado
    $(document).on('keydown', function (e) {
        if (e.key === 'Escape') closeModal();
        if (e.code === 'Space' && !$(e.target).is('input, textarea')) {
            e.preventDefault();
            togglePlay();
        }
    });

    // ── Iniciar ──
    loadFeatured();
});
