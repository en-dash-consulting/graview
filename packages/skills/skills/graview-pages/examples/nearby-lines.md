# Lines at Nearby come from parts marked with their record

At Nearby the one face draws a line from each part of the page in sight to
its record's building (Graview HQ
feature:f-docs-nearby-lines-need-record-marks). It finds those parts by
their marks, not by what they look like, so a page of your own draws no
line until it marks them:

```tsx
// code: a home or page drawn in React, in the host's own page
<li data-graview-record={task.id}>
  <a href={`/tasks/${task.id}`}>{task.label}</a>
</li>
```

- **A page or home of your own** (a React page, a design's surface, a
  `Shell`'s home): mark each part that shows a record with
  `data-graview-record="<id>"`, the mark the built-in pages put on their
  rows, or `data-record="<id>"`. A link whose address is the record's own
  page (`/tasks/t1`) draws one too. A card that opens on a click handler
  and carries neither draws none, and Nearby's camera, which frames the
  records a page marks, leaves it out.
- **A worker view or a frame view** cannot be read by the page: it marks
  `data-record="<id>"` (`graview-view-links`), and its host reports where
  each marked part is, in sight or not, so the line leaves from it. A
  view of one record that marks nothing still has its one line, to that
  record.
- **The shipped lenses and a declared home's blocks** mark themselves
  (`data-graview-pick`, `data-graview-record`): nothing to add.

## Then find out whether it worked

Open the page on the one face, go to Nearby, and see a line from each part
in sight to its building. A part with no line is a part with no mark.
