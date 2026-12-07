/**
 * The vocabulary an Ontology author may use, as plain data.
 *
 * <p>{@link org.sequeless.app.vocabulary.VocabularyCatalogue} holds every datatype, property flag,
 * trigger kind, side effect kind, derivation kind and criterion operator with its label and
 * description. It depends on the released ontology contracts and on {@link
 * org.sequeless.app.query.PropertyOperators} for the operators a datatype accepts, and on nothing
 * from {@code org.sequeless.store.core}. The REST layer in {@code org.sequeless.app.rest} maps it to
 * the response shape.
 */
package org.sequeless.app.vocabulary;
