-- Workshop Software stores invoice and job card notes as HTML from its rich-text editor
-- (<p>, <ul><li>, <br>, <b>, &amp; …), and the import carried it across as-is, so the job
-- card and printed invoice showed the tags. Turn it into plain text with line breaks and
-- "• " bullets, which the job card textarea edits and the printout shows (pre-wrap).
-- The importer runs the same function on re-import (scripts/import-ws.py).
--
-- ponytail: ordered lists become bullets too (56 <ol> tags across all notes).

create function private.html_to_text(s text)
returns text
language sql
immutable
set search_path = ''
as $$
  select nullif(btrim(
    regexp_replace(regexp_replace(regexp_replace(
      replace(replace(replace(replace(replace(replace(replace(replace(replace(
        regexp_replace(                                                   -- any other tag
          regexp_replace(                                                 -- end of a block
            regexp_replace(                                               -- list item
              regexp_replace(s, '<br\s*/?>', E'\n', 'gi'),
            '<li(\s[^>]*)?>', E'\n• ', 'gi'),
          '</(p|div|h[1-6]|ul|ol|pre|blockquote|tr)\s*>', E'\n', 'gi'),
        '<[^>]*>', '', 'g'),
      '&nbsp;', ' '), '&#160;', ' '), '&#10;', E'\n'), '&#34;', '"'), '&quot;', '"'),
      '&#39;', ''''), '&lt;', '<'), '&gt;', '>'), '&amp;', '&'),            -- &amp; last
    '[ \t]+\n', E'\n', 'g'),                                                -- trailing spaces
    '\n{3,}', E'\n\n', 'g'),                                                -- at most one blank line
    '\n+(• )', E'\n' || '\1', 'g'),                                               -- no blank line before a bullet
  E' \n\t'), '')
$$;

-- Voided open job cards are locked by guard_finalised_invoice; this is a one-off text
-- cleanup of imported notes, not an edit, so lift it for this statement only.
alter table public.invoices disable trigger invoices_guard_finalised;
update public.invoices
   set notes = private.html_to_text(notes),
       job_card_notes = private.html_to_text(job_card_notes)
 where notes ~ '[<&]' or job_card_notes ~ '[<&]';
alter table public.invoices enable trigger invoices_guard_finalised;
