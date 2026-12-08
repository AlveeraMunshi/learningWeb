/* The Side Quest Map — final re-edit
   js/map.js

   The argument this version makes, and the reason the numbers work the
   way they do: the main quest gets CHEAPER the more side quests you have
   done. Every side quest knocks an hour off it, down to a floor of three.
   So the thing the original map treated as the obstacle is mechanically
   the thing that makes the day finish. You cannot read that off the page;
   you have to play it and watch the cost drop. That is the whole piece. */

(function () {
    'use strict';

    var DAY = 10;            // hours you start with
    var MAIN_BASE = 8;       // what the main quest costs if you do nothing else
    var MAIN_FLOOR = 3;      // it never gets cheaper than this
    var HALF = 8;            // what half a value bar represents
    var VALUES = ['ambition', 'love', 'freedom'];

    var state = {
        hours: DAY,
        ambition: 0,
        love: 0,
        freedom: 0,
        done: [],            // ids of finished side quests
        spent: 0,            // hours put into side quests
        log: [],             // readable history for the ending
        seen: {},            // which map cells have been scrolled into
        over: false
    };

    /* ---- elements ---------------------------------------------------- */

    var hud = document.getElementById('hud');
    var bars = document.getElementById('bars');
    var clock = document.getElementById('clock');
    var timeFill = document.getElementById('time-fill');
    var explored = document.getElementById('explored');
    var doneOut = document.getElementById('done');
    var costOut = document.getElementById('quest-cost');
    var mainQuest = document.getElementById('main-quest');
    var submitBtn = document.getElementById('submit-quest');
    var submitCost = document.getElementById('submit-cost');
    var quests = document.querySelectorAll('.quest');

    /* ---- the main quest moves every load ----------------------------- */

    // Five places it can be. The original always put it bottom right, which
    // meant the route was identical for everyone, every time.
    var SPOTS = [
        { top: 2150, left: 2050 },
        { top: 180,  left: 2080 },
        { top: 2250, left: 180  },
        { top: 1250, left: 2150 },
        { top: 2400, left: 1180 }
    ];

    function placeMainQuest() {
        var spot = SPOTS[Math.floor(Math.random() * SPOTS.length)];
        mainQuest.style.top = spot.top + 'px';
        mainQuest.style.left = spot.left + 'px';

        var note = document.getElementById('main-quest-note');
        note.textContent = 'It is not where it was last time you loaded this ' +
            'page. It is not where it is for anyone else reading it either.';
    }

    /* ---- the bars ---------------------------------------------------- */

    function buildBars() {
        var html = '';
        for (var i = 0; i < VALUES.length; i++) {
            var name = VALUES[i];
            html += '<span class="bar-row">' +
                '<span class="bar-name">' + name + '</span>' +
                '<span class="bar-track">' +
                    '<span class="bar-ghost" id="ghost-' + name + '"></span>' +
                    '<span class="bar-fill ' + name + '" id="fill-' + name + '"></span>' +
                '</span>' +
                '<span class="bar-num" id="num-' + name + '">0</span>' +
            '</span>';
        }
        bars.innerHTML = html;
    }

    // values go both ways from the centre, so work out where the bar starts
    function geometry(value) {
        var span = Math.min(Math.abs(value) / HALF, 1) * 50;
        return { left: value >= 0 ? 50 : 50 - span, width: span };
    }

    function drawBars(from) {
        for (var i = 0; i < VALUES.length; i++) {
            var name = VALUES[i];
            var g = geometry(from[name]);
            var fill = document.getElementById('fill-' + name);
            var num = document.getElementById('num-' + name);
            fill.style.left = g.left + '%';
            fill.style.width = g.width + '%';
            num.textContent = from[name] > 0 ? '+' + from[name] : from[name];
        }
    }

    function drawGhost(from) {
        for (var i = 0; i < VALUES.length; i++) {
            var name = VALUES[i];
            var g = geometry(from[name]);
            var ghost = document.getElementById('ghost-' + name);
            ghost.style.left = g.left + '%';
            ghost.style.width = g.width + '%';
        }
    }

    /* ---- the HUD ----------------------------------------------------- */

    function mainCost() {
        return Math.max(MAIN_FLOOR, MAIN_BASE - state.spent);
    }

    function drawHud() {
        clock.textContent = state.hours;
        timeFill.style.width = (state.hours / DAY * 100) + '%';
        doneOut.textContent = 'side quests: ' + state.done.length + ' of ' + quests.length;
        costOut.textContent = 'main quest: ' + mainCost() + 'h';
        submitCost.textContent = mainCost();
        explored.textContent = 'map seen: ' + coverage() + '%';
        drawBars(state);
        lockUnaffordable();
    }

    // grey out anything there is no longer time for
    function lockUnaffordable() {
        for (var i = 0; i < quests.length; i++) {
            var q = quests[i];
            if (q.classList.contains('done')) continue;
            var cost = parseInt(q.getAttribute('data-cost'), 10);
            if (cost > state.hours) q.classList.add('locked');
            else q.classList.remove('locked');
        }
        if (mainCost() > state.hours) mainQuest.classList.add('locked');
        else mainQuest.classList.remove('locked');
    }

    /* ---- how much of the map has been looked at ---------------------- */

    // The map is split into a 4x4 grid. Scrolling into a cell marks it.
    function markSeen() {
        var cell = Math.floor(window.scrollX / (2600 / 4)) + ',' +
                   Math.floor(window.scrollY / (2600 / 4));
        state.seen[cell] = true;
        explored.textContent = 'map seen: ' + coverage() + '%';
    }

    function coverage() {
        var n = 0;
        for (var k in state.seen) { if (state.seen.hasOwnProperty(k)) n++; }
        return Math.min(100, Math.round(n / 16 * 100));
    }

    /* ---- doing a quest ----------------------------------------------- */

    function deltaOf(el) {
        return {
            ambition: parseInt(el.getAttribute('data-a'), 10) || 0,
            love: parseInt(el.getAttribute('data-l'), 10) || 0,
            freedom: parseInt(el.getAttribute('data-f'), 10) || 0
        };
    }

    function preview(el) {
        if (state.over) return;
        var d = deltaOf(el);
        drawGhost({
            ambition: state.ambition + d.ambition,
            love: state.love + d.love,
            freedom: state.freedom + d.freedom
        });
        hud.classList.add('previewing');
    }

    function clearPreview() {
        hud.classList.remove('previewing');
    }

    function doQuest(el) {
        if (state.over || el.classList.contains('done')) return;
        var cost = parseInt(el.getAttribute('data-cost'), 10);
        if (cost > state.hours) return;

        var d = deltaOf(el);
        state.hours -= cost;
        state.spent += cost;
        state.ambition += d.ambition;
        state.love += d.love;
        state.freedom += d.freedom;
        state.done.push(el.id);
        state.log.push(el.querySelector('h2').textContent + ' (' + cost + 'h)');

        el.classList.add('done');
        clearPreview();
        drawHud();

        if (state.hours <= 0 || stuck()) end(false);
    }

    // out of road: nothing left you can pay for, including the work
    function stuck() {
        if (mainCost() <= state.hours) return false;
        for (var i = 0; i < quests.length; i++) {
            var q = quests[i];
            if (q.classList.contains('done')) continue;
            if (parseInt(q.getAttribute('data-cost'), 10) <= state.hours) return false;
        }
        return true;
    }

    function submitMain() {
        if (state.over) return;
        var cost = mainCost();
        if (cost > state.hours) return;
        state.hours -= cost;
        state.log.push('The main quest (' + cost + 'h)');
        drawHud();
        end(true);
    }

    /* ---- travel ------------------------------------------------------ */

    // Clicking a card brings it to the middle of the screen. On a map this
    // size, moving is most of the experience, so it should be smooth.
    function travelTo(el) {
        var box = el.getBoundingClientRect();
        window.scrollTo({
            left: window.scrollX + box.left - (window.innerWidth / 2) + (box.width / 2),
            top: window.scrollY + box.top - (window.innerHeight / 2) + (box.height / 2),
            behavior: 'smooth'
        });
    }

    /* ---- endings ----------------------------------------------------- */

    function ending() {
        var n = state.done.length;
        var scrolled = state.done.indexOf('quest-scroll') !== -1;
        var outside = state.done.indexOf('quest-outside') !== -1;
        var called = state.done.indexOf('quest-call') !== -1;

        if (state.submitted && n >= 4) {
            return {
                title: 'Now, here\'s to a successful day.',
                body: [
                    'You did ' + n + ' side quests, spent ' + state.spent +
                    ' hours on them, and you still managed to complete all ' +
                    'your work before 11:59.',
                    'You even made yourself more efficient at doing the thing ' +
                    'that was really important to you. Prioritizing your mental ' +
                    'health actually increases your productivity, and it didn\'t ' +
                    'actually stop you from completing the work you need to do. ' +
                    'The reason it took you ' + mainCost() + ' hours instead of ' +
                    MAIN_BASE + ' is everything else you did today.'
                ]
            };
        }
        if (state.submitted && n <= 1) {
            return {
                title: 'I guess you did your homework, but did you do ' +
                    'anything else? Did you enjoy the rest of your day?',
                body: [
                    'No one can blame you because you did what you were ' +
                    'supposed to do, but you\'re sitting there wondering what ' +
                    'could have been. You have ' + state.hours + ' hours left, ' +
                    'but you don\'t know what to do because you haven\'t asked ' +
                    'yourself.'
                ]
            };
        }
        if (state.submitted) {
            return {
                title: 'Submitted, eventually',
                body: [
                    'You did ' + n + ' side quests and got it in. A normal day, ' +
                    'which is not nothing.',
                    'The work came down to ' + mainCost() + ' hours on the way. ' +
                    'You can see the slope from here even if you did not ride ' +
                    'it all the way down.'
                ]
            };
        }
        if (scrolled) {
            return {
                title: 'You scrolled',
                body: [
                    'You literally wasted your day scrolling, so you didn\'t do ' +
                    'anything fun, and you didn\'t do your assignment.',
                    'You\'re actually a freaking bum. This is the only thing on ' +
                    'the map that\'s useless. It\'s here as a distraction, and ' +
                    'this map isn\'t interested in feeding your delusion.',
                    'What it does care about is things that increase your mental ' +
                    'health and productivity, not just waste your time.'
                ]
            };
        }
        return {
            title: 'The assignment did not move',
            body: [
                'So you kind of went overboard on the side quests. You did ' +
                n + ', spent ' + state.spent + ' hours on them, and here\'s ' +
                'your work: still taking ' + mainCost() + ' hours.',
                'That\'s still not okay. You still got to do your ' +
                'responsibilities and not go overboard.',
                outside || called
                    ? 'Although: you went outside, or you picked up the phone. ' +
                      'Of the two ways to lose a day, that is the one you get ' +
                      'to keep.'
                    : 'And you did not even go outside.'
            ]
        };
    }

    function end(submitted) {
        state.over = true;
        state.submitted = submitted;

        var e = ending();
        var titleEl = document.getElementById('ending-title');
        titleEl.textContent = e.title;
        // a couple of these headings are whole sentences, so step the size
        // down rather than letting them eat the card
        if (e.title.length > 40) titleEl.classList.add('long');
        else titleEl.classList.remove('long');

        var body = document.getElementById('ending-body');
        body.innerHTML = '';
        for (var i = 0; i < e.body.length; i++) {
            if (!e.body[i]) continue;
            var p = document.createElement('p');
            p.textContent = e.body[i];
            body.appendChild(p);
        }

        var ledger = document.getElementById('ending-ledger');
        ledger.innerHTML = '';
        for (var j = 0; j < state.log.length; j++) {
            var li = document.createElement('li');
            li.textContent = state.log[j];
            ledger.appendChild(li);
        }
        var tail = document.createElement('li');
        tail.textContent = 'Hours left: ' + state.hours + ' · map seen: ' +
            coverage() + '% · ambition ' + state.ambition + ', love ' +
            state.love + ', freedom ' + state.freedom;
        ledger.appendChild(tail);

        document.getElementById('ending').hidden = false;
    }

    /* ---- wiring ------------------------------------------------------ */

    buildBars();
    placeMainQuest();
    drawHud();
    markSeen();

    for (var i = 0; i < quests.length; i++) {
        (function (q) {
            var btn = q.querySelector('.do');
            btn.addEventListener('click', function (ev) {
                ev.stopPropagation();
                doQuest(q);
            });
            q.addEventListener('mouseenter', function () { preview(q); });
            q.addEventListener('mouseleave', clearPreview);
            q.addEventListener('click', function () { travelTo(q); });
        }(quests[i]));
    }

    submitBtn.addEventListener('click', function (ev) {
        ev.stopPropagation();
        submitMain();
    });
    mainQuest.addEventListener('click', function () { travelTo(mainQuest); });

    window.addEventListener('scroll', markSeen);

    document.getElementById('again').addEventListener('click', function () {
        window.location.reload();
    });
}());
