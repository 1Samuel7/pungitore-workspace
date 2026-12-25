# The star map is navigable

We decided that the star map is a viewport with its own camera and a small
toolbar: the map can be dragged to pan, zoomed with the wheel or with the
minus and plus buttons, read at its zoom percentage, and recentred with the
fit button. The camera fits the whole sky when the repository changes, and it
keeps the viewport centre fixed when zooming, the way a map does.

The motion is quiet and native: the next to-do's two rings breathe, the halo
of each constellation and a few background stars fade in and out slowly, and
buttons respond with a short opacity transition. Every loop runs in GPUI's own
animation clock, only while drawn, with no script timer and no re-render per
frame; the layout itself stays deterministic, so the map still does not move on
its own — it only pulses.
