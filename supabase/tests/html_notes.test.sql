-- WS rich-text notes → plain text (migration …150823_html_notes_to_text). Run: supabase test db
begin;
-- Branches (…20261110000000): postgres-side inserts go to Truganina.
select set_config('app.location', 'b1a00000-0000-4000-8000-000000000001', true);
create extension if not exists pgtap with schema extensions;
select plan(5);
select is(private.html_to_text('<p>CHECKED:</p><ul><li>ONE</li><li>TWO</li></ul>'), E'CHECKED:\n• ONE\n• TWO', 'paragraph then bullets, no blank lines');
select is(private.html_to_text('<p><b>Pads</b> &amp; rotors&nbsp;soon</p><p><br></p><p>Next</p>'), E'Pads & rotors soon\n\nNext', 'bold dropped, entities decoded, one blank line kept');
select is(private.html_to_text('a<br>b<br/>c'), E'a\nb\nc', 'line breaks');
select is(private.html_to_text('plain text'), 'plain text', 'plain text untouched');
select is(private.html_to_text('<p><br></p>'), null, 'empty HTML becomes null');
select * from finish();
rollback;
