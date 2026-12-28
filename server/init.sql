-- 테스트용 DB. 컨테이너가 처음 만들어질 때 한 번만 실행된다.
CREATE DATABASE blocking_note_test;
GRANT ALL PRIVILEGES ON blocking_note_test.* TO 'blocking_note'@'%';
