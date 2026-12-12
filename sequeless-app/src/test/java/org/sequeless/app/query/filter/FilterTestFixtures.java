package org.sequeless.app.query.filter;

import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.OptionalInt;
import java.util.Set;
import org.sequeless.kernel.identity.Principal;
import org.sequeless.kernel.identity.Scope;
import org.sequeless.kernel.identity.TenantId;
import org.sequeless.ontology.behaviour.api.Behaviour;
import org.sequeless.ontology.schema.api.AttributeDefinition;
import org.sequeless.ontology.schema.api.Cardinality;
import org.sequeless.ontology.schema.api.Datatype;
import org.sequeless.ontology.schema.api.DisplayHints;
import org.sequeless.ontology.schema.api.OntologyVersion;
import org.sequeless.ontology.schema.api.RelationshipDefinition;
import org.sequeless.ontology.schema.api.Schema;
import org.sequeless.ontology.schema.api.TypeDefinition;

/**
 * A small schema for the filter-language tests: a {@code Task} with a string {@code status}, an integer
 * {@code priority}, a multi-valued {@code tags}, and a single-valued {@code assignedTo} relationship to a {@code Person}
 * with a string {@code name}.
 */
public final class FilterTestFixtures {

    public static final String NS = "https://sequeless.org/ns/ft#";
    public static final String TASK_IRI = NS + "Task";
    public static final String PERSON_IRI = NS + "Person";
    public static final String STATUS_IRI = NS + "status";
    public static final String PRIORITY_IRI = NS + "priority";
    public static final String TAGS_IRI = NS + "tags";
    public static final String ASSIGNED_TO_IRI = NS + "assignedTo";
    public static final String NAME_IRI = NS + "name";

    public static final Scope SCOPE = new Scope(new TenantId("acme"), new Principal("alice", Set.of("member")));

    private static final Cardinality ONE = new Cardinality(0, OptionalInt.of(1));
    private static final Cardinality MANY = new Cardinality(0, OptionalInt.empty());

    public static final AttributeDefinition STATUS = new AttributeDefinition(
            STATUS_IRI,
            "status",
            ONE,
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING,
            true,
            true);
    public static final AttributeDefinition PRIORITY = new AttributeDefinition(
            PRIORITY_IRI,
            "priority",
            ONE,
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.INTEGER,
            true,
            true);
    public static final AttributeDefinition TAGS = new AttributeDefinition(
            TAGS_IRI,
            "tags",
            MANY,
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            Datatype.STRING,
            true,
            true);
    public static final RelationshipDefinition ASSIGNED_TO = new RelationshipDefinition(
            ASSIGNED_TO_IRI,
            "assignedTo",
            ONE,
            false,
            false,
            false,
            false,
            false,
            DisplayHints.none(),
            PERSON_IRI,
            Optional.empty(),
            false,
            true,
            false);
    public static final AttributeDefinition NAME = new AttributeDefinition(
            NAME_IRI, "name", ONE, false, false, false, false, false, DisplayHints.none(), Datatype.STRING, true, true);

    public static final TypeDefinition TASK = new TypeDefinition(
            TASK_IRI, "Task", List.of(), List.of(STATUS, PRIORITY, TAGS, ASSIGNED_TO), DisplayHints.none(), false);
    public static final TypeDefinition PERSON =
            new TypeDefinition(PERSON_IRI, "Person", List.of(), List.of(NAME), DisplayHints.none(), false);

    public static final Schema SCHEMA =
            new Schema(new OntologyVersion(1), NS, Optional.empty(), Map.of(), List.of(TASK, PERSON));
    public static final Behaviour BEHAVIOUR = new Behaviour(new OntologyVersion(1), Map.of(), Map.of());

    private FilterTestFixtures() {}

    public static QueryFieldRegistry registry() {
        return QueryFieldRegistry.of(SCHEMA, BEHAVIOUR, TASK_IRI);
    }
}
